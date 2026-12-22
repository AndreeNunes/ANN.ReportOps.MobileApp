import * as FileSystem from 'expo-file-system/legacy';
import uuid from 'react-native-uuid';

import api from '../api/config';
import { getOrderServiceById, updateOrderService } from '../storage/order_service';
import { downloadLocalFile } from '../util/syncMedia';

const MAX_MEDIA_SIZE = 20 * 1024 * 1024;

function isLocalFile(uri) {
  return typeof uri === 'string' && uri.startsWith('file://');
}

function contentTypeFor(uri, type) {
  if (type === 'signature' || /\.png(\?|$)/i.test(uri || '')) return 'image/png';
  return 'image/jpeg';
}

function extensionFor(contentType) {
  return contentType === 'image/png' ? 'png' : 'jpg';
}

function buildLocalMedia(orderService) {
  const stored = orderService?.media || {};
  const storedPhotos = stored.photos || [];
  const byUri = new Map(storedPhotos.map((item) => [item.localUri, item]));

  const photos = (orderService?.attachments || []).map((uri) => {
    const existing = byUri.get(uri) || {};
    return {
      id: existing.id || String(uuid.v4()),
      type: 'photo',
      localUri: uri,
      objectKey: existing.objectKey || null,
      uploadStatus: existing.uploadStatus || 'pending',
      contentType: existing.contentType || contentTypeFor(uri, 'photo'),
      sizeBytes: existing.sizeBytes || null,
      note: orderService?.attachments_notes?.[uri] ?? existing.note ?? null,
    };
  });

  const signatureUri = orderService?.signature;
  const existingSignature = stored.signature || {};
  // The signature canvas saves every drawing to a new file. It must therefore
  // receive a new media ID and bucket key instead of reusing an uploaded one.
  const signatureChanged = existingSignature.localUri !== signatureUri;
  const signature = signatureUri
    ? {
        id: signatureChanged ? String(uuid.v4()) : (existingSignature.id || String(uuid.v4())),
        type: 'signature',
        localUri: signatureUri,
        objectKey: signatureChanged ? null : (existingSignature.objectKey || null),
        uploadStatus: signatureChanged ? 'pending' : (existingSignature.uploadStatus || 'pending'),
        contentType: existingSignature.contentType || 'image/png',
        sizeBytes: signatureChanged ? null : (existingSignature.sizeBytes || null),
        note: null,
      }
    : null;

  return { photos, signature };
}

async function readFileSize(media) {
  if (media.sizeBytes) return media.sizeBytes;
  if (!isLocalFile(media.localUri)) {
    throw new Error('A mídia ainda não está disponível neste dispositivo.');
  }

  const info = await FileSystem.getInfoAsync(media.localUri, { size: true });
  if (!info.exists || !info.size) throw new Error('Arquivo de mídia não encontrado no dispositivo.');
  if (info.size > MAX_MEDIA_SIZE) throw new Error('Cada foto ou assinatura pode ter no máximo 20 MB.');
  return info.size;
}

async function requestUploadUrls(orderServiceId, media) {
  const response = await api.post(
    '/v1/ordem-service-attachment/upload-urls/' + orderServiceId,
    { media }
  );
  return response.data;
}

async function completeUpload(orderServiceId, media) {
  const response = await api.put(
    '/v1/ordem-service-attachment/complete/' + orderServiceId,
    { media }
  );
  return response.data;
}

async function uploadFile(uploadUrl, media) {
  const fileResponse = await fetch(media.localUri);
  if (!fileResponse.ok) throw new Error('Não foi possível ler uma mídia local.');

  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': media.contentType },
    body: await fileResponse.blob(),
  });

  if (!uploadResponse.ok) throw new Error('Falha ao enviar mídia (' + uploadResponse.status + ').');
}

export async function persistLocalMedia(sourceUri, orderServiceId, type = 'photo') {
  if (!isLocalFile(sourceUri)) {
    throw new Error('A imagem selecionada não está disponível localmente.');
  }

  const contentType = contentTypeFor(sourceUri, type);
  const directory = FileSystem.documentDirectory + 'reports/' + orderServiceId + '/media';
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

  const destination = directory + '/' + type + '_' + String(uuid.v4()) + '.' + extensionFor(contentType);
  await FileSystem.copyAsync({ from: sourceUri, to: destination });
  return destination;
}

export async function syncReportMedia({ orderServiceId, orderService }) {
  const media = buildLocalMedia(orderService);
  const allMedia = [...media.photos, ...(media.signature ? [media.signature] : [])];
  const pending = allMedia.filter((item) => !item.objectKey || item.uploadStatus !== 'uploaded');

  for (const item of pending) item.sizeBytes = await readFileSize(item);

  if (pending.length) {
    const requestItems = pending.map((item) => ({
      id: item.id,
      type: item.type,
      content_type: item.contentType,
      size_bytes: item.sizeBytes,
      note: item.note,
    }));

    const uploadResponse = await requestUploadUrls(orderServiceId, requestItems);
    if (!uploadResponse?.success) {
      throw new Error(uploadResponse?.message || 'Não foi possível preparar o envio das mídias.');
    }

    const uploads = new Map(
      (uploadResponse.data?.uploads || []).map((upload) => [upload.id, upload])
    );

    for (const item of pending) {
      const upload = uploads.get(item.id);
      if (!upload) throw new Error('O servidor não retornou uma URL para uma mídia.');

      try {
        await uploadFile(upload.upload_url, item);
        item.objectKey = upload.object_key;
        item.uploadStatus = 'uploaded';
        await updateOrderService(orderServiceId, {
          media: { photos: media.photos, signature: media.signature },
        });
      } catch (error) {
        item.uploadStatus = 'failed';
        await updateOrderService(orderServiceId, {
          media: { photos: media.photos, signature: media.signature },
        });
        throw error;
      }
    }
  }

  const finalResponse = await completeUpload(
    orderServiceId,
    allMedia.map((item) => ({
      id: item.id,
      type: item.type,
      object_key: item.objectKey,
      content_type: item.contentType,
      size_bytes: item.sizeBytes,
      note: item.note,
    }))
  );

  if (!finalResponse?.success) {
    throw new Error(finalResponse?.message || 'Não foi possível confirmar as mídias enviadas.');
  }

  await updateOrderService(orderServiceId, {
    media: { photos: media.photos, signature: media.signature },
  });

  return { media };
}

export async function getRemoteMedia(orderServiceId) {
  try {
    const response = await api.get('/v1/ordem-service-attachment/media/' + orderServiceId);
    if (!response.data?.success) {
      throw new Error(response.data?.message || 'Não foi possível obter as mídias do relatório.');
    }
    return response.data.data?.media || [];
  } catch (error) {
    const message = error?.response?.data?.message || error?.message;
    throw new Error(message || 'Não foi possível obter as mídias do relatório.');
  }
}

// Downloads server media into the app's private storage during device sync.
// Presigned URLs are used only for this transfer and are never persisted.
export async function hydrateOrderServiceMedia(orderServiceId, { orderService, persist = true } = {}) {
  const order = orderService || await getOrderServiceById(orderServiceId);
  let remote = order?.mediaManifest;
  if (!Array.isArray(remote)) remote = await getRemoteMedia(orderServiceId);
  const cache = order?.media || order?.mediaCache || {};
  const cachedById = new Map([...(cache.photos || []), ...(cache.signature ? [cache.signature] : [])].map(item => [item.id, item]));
  const directory = `${FileSystem.documentDirectory}reports/${orderServiceId}/media`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const photos = [];
  const notes = {};
  const media = { photos: [], signature: null };
  let urls = null;

  for (const item of remote) {
    const ext = item.content_type === 'image/png' ? 'png' : 'jpg';
    const localUri = `${directory}/${item.type}_${item.id}.${ext}`;
    const cached = cachedById.get(item.id);
    const info = await FileSystem.getInfoAsync(localUri, { size: true });
    const current = cached?.objectKey === item.object_key &&
      cached?.updatedAt === item.updated_at && info.exists &&
      (!item.size_bytes || info.size === Number(item.size_bytes));
    if (!current) {
      if (!item.download_url && !urls) urls = new Map((await getRemoteMedia(orderServiceId)).map(value => [value.id, value.download_url]));
      const url = item.download_url || urls?.get(item.id);
      if (!url) throw new Error('Uma mídia da OS não está disponível para download.');
      await downloadLocalFile(url, localUri, item.size_bytes);
    }
    const localItem = {
      id: item.id,
      type: item.type,
      localUri,
      objectKey: item.object_key,
      uploadStatus: 'uploaded',
      contentType: item.content_type,
      sizeBytes: item.size_bytes,
      note: item.note || null,
      updatedAt: item.updated_at,
    };
    if (item.type === 'photo') {
      photos.push(localUri);
      media.photos.push(localItem);
      if (item.note) notes[localUri] = item.note;
    } else if (item.type === 'signature') {
      media.signature = localItem;
      // Legacy service-order signatures remain readable offline.
    }
  }
  const fields = { attachments: photos, attachments_notes: notes, signature: media.signature?.localUri || null, media, mediaCache: null };
  if (persist) await updateOrderService(orderServiceId, fields);
  return fields;
}
