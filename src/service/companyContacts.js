import * as FileSystem from 'expo-file-system/legacy';

import api from '../api/config';
import { isConnectedNetwork } from '../util/network';
import { downloadLocalFile, mapSyncItems } from '../util/syncMedia';
import {
  getCompanyContact,
  getCompanyContacts,
  getStoredCompanyContacts,
  markLocalCompanyContactDeleted,
  replaceRemoteCompanyContacts,
  saveCompanyContacts,
  upsertLocalCompanyContact,
} from '../storage/company_contacts';

function signaturePath(companyId, contactId) {
  return `${FileSystem.documentDirectory}company-contacts/${companyId}/${contactId}/signature.png`;
}

async function fileExists(uri) {
  if (!uri || !uri.startsWith('file://')) return false;
  const info = await FileSystem.getInfoAsync(uri);
  return Boolean(info.exists);
}

async function hydrateSignature(companyId, contact, cached) {
  if (!contact.signature_download_url) return contact;
  const localUri = signaturePath(companyId, contact.id);
  const exists = await fileExists(localUri);
  const localIsCurrent = exists && cached?.signature_local_updated_at === contact.signature_updated_at;
  if (localIsCurrent) return { ...contact, signature_local_uri: localUri, signature_local_updated_at: cached.signature_local_updated_at };

  await FileSystem.makeDirectoryAsync(localUri.slice(0, localUri.lastIndexOf('/')), { intermediates: true });
  await downloadLocalFile(contact.signature_download_url, localUri, contact.signature_size_bytes);
  return {
    ...contact,
    signature_local_uri: localUri,
    signature_local_updated_at: contact.signature_updated_at || new Date().toISOString(),
  };
}

export async function getAllCompanyContacts(companyId, { refresh = true, strict = false } = {}) {
  const connected = await isConnectedNetwork();
  if (!connected && strict) throw new Error('Sem conexão para atualizar clientes e assinaturas.');
  if (!connected || !refresh) return getCompanyContacts(companyId);
  try {
    const response = await api.get(`/v1/company/${companyId}/contacts`);
    if (!response.data?.success) throw new Error(response.data?.message || 'Não foi possível obter clientes.');
    const cached = new Map((await getStoredCompanyContacts(companyId)).map(contact => [contact.id, contact]));
    const results = await mapSyncItems(response.data.data || [], 3, contact => {
      const local = cached.get(contact.id);
      // Never overwrite a signature or contact awaiting upload with server data.
      if (local?.sync === false || local?.signature_pending) return local;
      return hydrateSignature(companyId, contact, local);
    });
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    const hydrated = results.map(result => result.value);
    return replaceRemoteCompanyContacts(companyId, hydrated);
  } catch (error) {
    if (strict) throw error;
    const cached = await getCompanyContacts(companyId);
    if (cached.length) return cached;
    throw error;
  }
}

export async function saveCompanyContact(companyId, payload, { deferSync = false } = {}) {
  if (!payload?.name?.trim()) throw new Error('O nome do cliente é obrigatório.');
  const local = await upsertLocalCompanyContact(companyId, {
    ...payload,
    name: payload.name.trim(),
    email: payload.email?.trim() || null,
    phone: payload.phone?.trim() || null,
  });
  if (!deferSync && await isConnectedNetwork()) await syncCompanyContacts(companyId);
  return (await getCompanyContact(companyId, local.id)) || local;
}

export async function deleteCompanyContact(companyId, contactId) {
  await markLocalCompanyContactDeleted(companyId, contactId);
  if (await isConnectedNetwork()) await syncCompanyContacts(companyId);
}

export async function saveCompanyContactSignature(companyId, contactId, sourceUri) {
  const localUri = signaturePath(companyId, contactId);
  await FileSystem.makeDirectoryAsync(localUri.slice(0, localUri.lastIndexOf('/')), { intermediates: true });
  await FileSystem.copyAsync({ from: sourceUri, to: localUri });
  await upsertLocalCompanyContact(companyId, {
    id: contactId,
    signature_local_uri: localUri,
    signature_pending: true,
    signature_local_updated_at: new Date().toISOString(),
  });
  // A assinatura já está disponível para o PDF assim que foi copiada para a
  // área privada. O envio pode continuar em segundo plano sem prender a tela.
  if (await isConnectedNetwork()) {
    syncCompanyContacts(companyId).catch(error => {
      console.warn('[company contacts] assinatura pendente de sincronização:', error?.message);
    });
  }
}

async function uploadSignature(companyId, contact) {
  if (!await fileExists(contact.signature_local_uri)) {
    throw new Error(`A assinatura de ${contact.name} não está disponível neste dispositivo.`);
  }
  const info = await FileSystem.getInfoAsync(contact.signature_local_uri, { size: true });
  const metadata = { content_type: 'image/png', size_bytes: info.size };
  const upload = await api.post(
    `/v1/company/${companyId}/contacts/${contact.id}/signature/upload-url`, metadata
  );
  if (!upload.data?.success) throw new Error(upload.data?.message || 'Não foi possível preparar o envio da assinatura.');
  const fileResponse = await fetch(contact.signature_local_uri);
  const putResponse = await fetch(upload.data.data.upload_url, {
    method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: await fileResponse.blob(),
  });
  if (!putResponse.ok) throw new Error('Não foi possível enviar a assinatura.');
  const complete = await api.put(
    `/v1/company/${companyId}/contacts/${contact.id}/signature/complete`,
    { ...metadata, object_key: upload.data.data.object_key }
  );
  if (!complete.data?.success) throw new Error(complete.data?.message || 'Não foi possível confirmar a assinatura.');
  return { ...contact, ...complete.data.data, signature_local_uri: contact.signature_local_uri,
    signature_local_updated_at: complete.data.data.signature_updated_at, signature_pending: false };
}

export async function syncCompanyContacts(companyId) {
  const all = await getCompanyContactsIncludingDeleted(companyId);
  let updated = [...all];
  for (const contact of all.filter(item => item.sync === false)) {
    if (contact.deleted) {
      await api.delete(`/v1/company/${companyId}/contacts/${contact.id}`);
      updated = updated.filter(item => item.id !== contact.id);
      continue;
    }
    const response = await api.post(`/v1/company/${companyId}/contacts`, {
      id: contact.id, name: contact.name, email: contact.email, phone: contact.phone,
    });
    if (!response.data?.success) throw new Error(response.data?.message || 'Não foi possível sincronizar um cliente.');
    const saved = { ...contact, ...response.data.data, sync: true };
    updated = updated.map(item => item.id === contact.id ? saved : item);
  }
  await saveCompanyContacts(companyId, updated);

  for (const contact of [...updated].filter(item => item.signature_pending && !item.deleted)) {
    const saved = await uploadSignature(companyId, contact);
    updated = updated.map(item => item.id === contact.id ? { ...saved, sync: true } : item);
    await saveCompanyContacts(companyId, updated);
  }
  return updated.filter(item => !item.deleted);
}

async function getCompanyContactsIncludingDeleted(companyId) {
  return getStoredCompanyContacts(companyId);
}

export async function hydrateAllCompanyContacts(companies, onProgress) {
  let completed = 0;
  const results = await mapSyncItems(companies || [], 3, async company => {
    try {
      await syncCompanyContacts(company.id);
      return await getAllCompanyContacts(company.id, { refresh: true, strict: true });
    } finally { onProgress?.(++completed, companies.length); }
  });
  const failures = results.filter(result => result.status === 'rejected');
  if (failures.length) throw new Error(`Não foi possível sincronizar clientes de ${failures.length} empresa(s). Tente novamente.`);
}
