import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';

const keyFor = companyId => `@company_contacts_${companyId}`;

export async function getCompanyContacts(companyId) {
  if (!companyId) return [];
  const list = await getStoredCompanyContacts(companyId);
  return list.filter(item => !item.deleted);
}

export async function getStoredCompanyContacts(companyId) {
  if (!companyId) return [];
  const value = await AsyncStorage.getItem(keyFor(companyId));
  return value ? JSON.parse(value) : [];
}

export async function getCompanyContact(companyId, contactId) {
  const contacts = await getCompanyContacts(companyId);
  return contacts.find(item => item.id === contactId) || null;
}

export async function saveCompanyContacts(companyId, contacts) {
  await AsyncStorage.setItem(keyFor(companyId), JSON.stringify(contacts));
  return contacts;
}

export async function upsertLocalCompanyContact(companyId, fields) {
  const value = await AsyncStorage.getItem(keyFor(companyId));
  const list = value ? JSON.parse(value) : [];
  const id = fields.id || String(uuid.v4());
  const current = list.find(item => item.id === id) || {};
  const next = {
    ...current,
    ...fields,
    id,
    company_id: companyId,
    deleted: false,
    sync: false,
    updated_at: new Date().toISOString(),
  };
  const updated = current.id
    ? list.map(item => item.id === id ? next : item)
    : [...list, next];
  await saveCompanyContacts(companyId, updated);
  return next;
}

export async function markLocalCompanyContactDeleted(companyId, contactId) {
  const value = await AsyncStorage.getItem(keyFor(companyId));
  const list = value ? JSON.parse(value) : [];
  const updated = list.map(item => item.id === contactId
    ? { ...item, deleted: true, sync: false, updated_at: new Date().toISOString() }
    : item
  );
  await saveCompanyContacts(companyId, updated);
}

export async function replaceRemoteCompanyContacts(companyId, remoteContacts) {
  const value = await AsyncStorage.getItem(keyFor(companyId));
  const local = value ? JSON.parse(value) : [];
  const pending = local.filter(item => item.sync === false || item.signature_pending);
  const pendingIds = new Set(pending.map(item => item.id));
  const remote = remoteContacts
    .filter(item => !pendingIds.has(item.id))
    .map(item => ({ ...item, sync: true, deleted: false }));
  await saveCompanyContacts(companyId, [...remote, ...pending]);
  return [...remote, ...pending].filter(item => !item.deleted);
}
