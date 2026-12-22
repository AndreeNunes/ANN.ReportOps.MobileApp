const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise the actual service functions with native modules/API replaced by
// in-memory doubles; no emulator, network, database or credentials are used.
function load(file, bindings) {
  const source = readFileSync(path.join(__dirname, '..', file), 'utf8');
  const names = [...source.matchAll(/export async function (\w+)/g)].map(match => match[1]);
  const body = source.replace(/^import[\s\S]*?;\n/gm, '').replace(/export async function /g, 'async function ');
  return vm.runInNewContext(`(function(){${body}\nreturn {${names.join(',')}};})()`, { console, ...bindings });
}

function fixture() {
  const files = new Map();
  let downloads = 0;
  let fail = false;
  const FileSystem = {
    documentDirectory: 'file:///app/',
    getInfoAsync: async uri => ({ exists: files.has(uri), size: files.get(uri) }),
    makeDirectoryAsync: async () => {},
    deleteAsync: async uri => { files.delete(uri); },
    moveAsync: async ({ from, to }) => { files.set(to, files.get(from)); files.delete(from); },
    downloadAsync: async (_url, uri) => {
      downloads++;
      files.set(uri, fail ? 3 : 10);
      if (fail) throw new Error('Connection lost');
      return { status: 200 };
    },
  };
  const helpers = load('src/util/syncMedia.js', { FileSystem });
  return { FileSystem, helpers, files, downloads: () => downloads, fail: () => { fail = true; } };
}

test('second OS sync reuses files and manifest without requesting URLs; missing/changed media download again', async () => {
  const f = fixture();
  let requests = 0;
  const manifest = [{ id: 'p1', type: 'photo', object_key: 'key', content_type: 'image/jpeg', size_bytes: 10, updated_at: 'v1' }];
  const service = load('src/service/reportOrdemServiceAttachment.js', {
    FileSystem: f.FileSystem, ...f.helpers,
    api: { get: async () => { requests++; return { data: { success: true, data: { media: manifest.map(item => ({ ...item, download_url: 'url' })) } } }; } },
  });
  const first = await service.hydrateOrderServiceMedia('os', { persist: false, orderService: { mediaManifest: manifest } });
  const second = await service.hydrateOrderServiceMedia('os', { persist: false, orderService: { ...first, mediaManifest: manifest } });
  assert.equal(f.downloads(), 1);
  assert.equal(requests, 1);
  f.files.delete(second.attachments[0]);
  await service.hydrateOrderServiceMedia('os', { persist: false, orderService: { ...second, mediaManifest: manifest } });
  assert.equal(f.downloads(), 2);
  manifest[0].updated_at = 'v2';
  await service.hydrateOrderServiceMedia('os', { persist: false, orderService: { ...second, mediaManifest: manifest } });
  assert.equal(f.downloads(), 3);
});

test('empty OS manifest removes references without API/download calls', async () => {
  const f = fixture();
  const service = load('src/service/reportOrdemServiceAttachment.js', { FileSystem: f.FileSystem, ...f.helpers });
  const fields = await service.hydrateOrderServiceMedia('os', { persist: false, orderService: { mediaManifest: [] } });
  assert.equal(fields.attachments.length, 0);
  assert.equal(fields.signature, null);
  assert.equal(f.downloads(), 0);
});

test('explicit server import keeps cached media versions for the next hydration', async () => {
  const media = { photos: [{ id: 'photo', objectKey: 'key', updatedAt: 'v1' }] };
  let orders = [{ id: 'os', media }];
  const values = new Map();
  const storage = load('src/storage/report.js', {
    AsyncStorage: { getItem: async key => values.get(key) || null, setItem: async (key, value) => { values.set(key, value); } },
    ORDEM_SERVICE: {}, REPORT: {},
    getOrderService: async () => orders,
    getNeedsAssessments: async () => [],
    replaceAllOrderServices: async list => { orders = list; },
    replaceAllNeedsAssessments: async () => {},
  });
  await storage.addReportsFromServer([{
    report: { id: 'report', id_reference: 'os', type: 'ORDEM_SERVICE' },
    ordem_service: { id: 'os' }, media_manifest: [],
  }], { replaceExistingWithServer: true });
  assert.equal(orders[0].mediaCache, media);
  assert.equal(orders[0].mediaManifest.length, 0);
});

test('truncated download preserves the previous offline file', async () => {
  const f = fixture();
  f.files.set('file:///old.png', 10);
  await assert.rejects(f.helpers.downloadLocalFile('url', 'file:///old.png', 20), /Download incompleto/);
  assert.equal(f.files.get('file:///old.png'), 10);
  assert.equal(f.files.has('file:///old.png.download'), false);
});

for (const kind of ['contact', 'technician']) {
  test(`${kind} signatures use cached version, download changed versions, protect pending edits and report failure`, async () => {
    const f = fixture();
    let local = [];
    const remote = { id: 't1', name: 'Name', signature_download_url: 'url', signature_size_bytes: 10, signature_updated_at: 'v1' };
    const api = { get: async () => ({ data: { success: true, data: [{ ...remote }] } }) };
    const replace = async items => { local = items; return items; };
    const bindings = { FileSystem: f.FileSystem, ...f.helpers, api, isConnectedNetwork: async () => true };
    let refresh;
    if (kind === 'contact') {
      Object.assign(bindings, { getStoredCompanyContacts: async () => local, getCompanyContacts: async () => local, replaceRemoteCompanyContacts: async (_id, items) => replace(items) });
      const service = load('src/service/companyContacts.js', bindings);
      refresh = () => service.getAllCompanyContacts('company', { strict: true });
    } else {
      Object.assign(bindings, { getStoredTechnicians: async () => local, getTechnicians: async () => local, replaceRemoteTechnicians: replace });
      const service = load('src/service/technicians.js', bindings);
      refresh = () => service.getAllTechnicians({ strict: true });
    }
    await refresh(); await refresh();
    assert.equal(f.downloads(), 1);
    remote.signature_updated_at = 'v2';
    await refresh();
    assert.equal(f.downloads(), 2);
    local[0].signature_pending = true;
    remote.signature_updated_at = 'v3';
    await refresh();
    assert.equal(f.downloads(), 2);
    local[0].signature_pending = false;
    f.fail();
    await assert.rejects(refresh(), /Connection lost/);
    assert.equal(f.files.get(local[0].signature_local_uri), 10, 'last working offline signature is preserved');
  });
}

test('bounded workers collect failures and finish remaining work', async () => {
  const { helpers } = fixture();
  let active = 0, peak = 0;
  const result = await helpers.mapSyncItems([1, 2, 3, 4, 5], 2, async item => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    if (item === 2) throw new Error('failed');
    return item;
  });
  assert.equal(peak, 2);
  assert.equal(result.filter(item => item.status === 'fulfilled').length, 4);
  assert.equal(result[1].status, 'rejected');
});
