import * as FileSystem from 'expo-file-system/legacy';
import uuid from 'react-native-uuid';

import api from '../api/config';
import { getNeedsAssessments, updateNeedsAssessment } from '../storage/needs_assessment';
import { getRemoteMedia } from './reportOrdemServiceAttachment';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_MANIFEST = 500;

const extension = type => type === 'image/png' ? 'png' : 'jpg';
const directoryFor = (referenceId, group) =>
  `${FileSystem.documentDirectory}reports/${referenceId}/needs-assessment/${group}`;

export async function persistNeedsPhoto(asset, referenceId, group) {
  const sourceUri = asset?.uri;
  if (!sourceUri?.startsWith('file://')) {
    throw new Error('A foto selecionada não está disponível no dispositivo.');
  }
  const contentType = asset.mimeType === 'image/png' || /\.png($|\?)/i.test(sourceUri)
    ? 'image/png' : 'image/jpeg';
  const id = String(uuid.v4());
  const directory = directoryFor(referenceId, group);
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const localUri = `${directory}/${id}.${extension(contentType)}`;
  await FileSystem.copyAsync({ from: sourceUri, to: localUri });
  const info = await FileSystem.getInfoAsync(localUri, { size: true });
  if (!info.exists || !info.size || info.size > MAX_BYTES) {
    await FileSystem.deleteAsync(localUri, { idempotent: true });
    throw new Error('A foto deve ter no máximo 20 MB.');
  }
  return {
    id, group, localUri, objectKey: null, uploadStatus: 'pending',
    contentType, sizeBytes: info.size, note: null,
  };
}

async function uploadPhoto(url, photo) {
  // Send the file directly from native storage, without materializing a Blob in JS.
  let response;
  try {
    response = await FileSystem.uploadAsync(url, photo.localUri, {
      httpMethod: 'PUT',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: { 'Content-Type': photo.contentType },
    });
  } catch (_) {
    throw new Error('Falha de conexão ao enviar uma foto. Tente sincronizar novamente.');
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Falha ao enviar foto (${response.status}).`);
  }
}

export async function syncNeedsMedia(referenceId, assessment, onProgress) {
  const photos = [...(assessment.photos || [])];
  if (photos.length > MAX_MANIFEST) {
    throw new Error('O limite é de 500 fotos por levantamento.');
  }
  const pending = photos.filter(photo => !photo.objectKey || photo.uploadStatus !== 'uploaded');
  for (const photo of pending) {
    const info = await FileSystem.getInfoAsync(photo.localUri || '', { size: true });
    if (!info.exists || !info.size) {
      throw new Error(`Foto indisponível no dispositivo: ${photo.group}.`);
    }
    if (info.size > MAX_BYTES) throw new Error('Cada foto pode ter no máximo 20 MB.');
    photo.sizeBytes = info.size;
  }

  let completed = 0;
  onProgress?.({ phase: 'upload', completed, total: pending.length });
  for (let start = 0; start < pending.length; start += 30) {
    const batch = pending.slice(start, start + 30);
    const response = await api.post(`/v1/ordem-service-attachment/upload-urls/${referenceId}`, {
      media: batch.map(photo => ({
        id: photo.id, type: 'photo', group: photo.group,
        content_type: photo.contentType, size_bytes: photo.sizeBytes,
        note: photo.note,
      })),
    });
    if (!response.data?.success) throw new Error(response.data?.message || 'Falha ao preparar fotos.');
    const uploads = new Map((response.data.data?.uploads || []).map(item => [item.id, item]));
    for (let offset = 0; offset < batch.length; offset += 3) {
      const group = batch.slice(offset, offset + 3);
      const results = await Promise.allSettled(group.map(async photo => {
        const upload = uploads.get(photo.id);
        if (!upload) throw new Error('URL de envio ausente para uma foto.');
        await uploadPhoto(upload.upload_url, photo);
        return upload.object_key;
      }));
      let firstError = null;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          group[index].objectKey = result.value;
          group[index].uploadStatus = 'uploaded';
          completed += 1;
        } else if (!firstError) {
          firstError = result.reason;
        }
      });
      // Keep successful uploads after a partial failure so retry does not resend them.
      await updateNeedsAssessment(referenceId, { photos });
      onProgress?.({ phase: 'upload', completed, total: pending.length });
      if (firstError) throw firstError;
    }
  }

  if (photos.some(photo => !photo.objectKey)) {
    throw new Error('Há fotos que ainda não foram enviadas.');
  }
  onProgress?.({ phase: 'confirm', completed, total: pending.length });
  const response = await api.put(`/v1/ordem-service-attachment/complete/${referenceId}`, {
    base_media: assessment.baseMedia || [],
    media: photos.map(photo => ({
      id: photo.id, type: 'photo', group: photo.group,
      object_key: photo.objectKey, content_type: photo.contentType,
      size_bytes: photo.sizeBytes, note: photo.note,
    })),
  });
  if (!response.data?.success) throw new Error(response.data?.message || 'Falha ao confirmar fotos.');
  const baseMedia = (response.data.data?.media_manifest || []).map(item => ({
    id: item.id, object_key: item.object_key, updated_at: item.updated_at,
  }));
  await updateNeedsAssessment(referenceId, { photos, baseMedia });
  return photos;
}

async function localFileIsCurrent(photo) {
  if (!photo.localUri?.startsWith('file://')) return false;
  const info = await FileSystem.getInfoAsync(photo.localUri, { size: true });
  return info.exists && (!photo.sizeBytes || info.size === photo.sizeBytes);
}

export async function hydrateNeedsMedia(onProgress, onlyReferenceId = null) {
  const assessments = (await getNeedsAssessments()).filter(item => !onlyReferenceId || item.id === onlyReferenceId);
  let downloaded = 0;
  for (const assessment of assessments) {
    const missing = [];
    for (const photo of assessment.photos || []) {
      if (photo.objectKey && !await localFileIsCurrent(photo)) missing.push(photo);
    }
    if (!missing.length) continue;
    const remote = await getRemoteMedia(assessment.id);
    const remoteById = new Map(remote.map(item => [item.id, item]));
    const photos = [...(assessment.photos || [])];
    for (const photo of missing) {
      const item = remoteById.get(photo.id);
      if (!item?.download_url) throw new Error(`Foto indisponível no servidor: ${photo.group}.`);
      const directory = directoryFor(assessment.id, photo.group);
      await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
      const localUri = `${directory}/${photo.id}.${extension(photo.contentType)}`;
      await FileSystem.deleteAsync(localUri, { idempotent: true });
      await FileSystem.downloadAsync(item.download_url, localUri);
      const info = await FileSystem.getInfoAsync(localUri, { size: true });
      if (!info.exists || (photo.sizeBytes && info.size !== photo.sizeBytes)) {
        await FileSystem.deleteAsync(localUri, { idempotent: true });
        throw new Error(`Download incompleto: ${photo.group}.`);
      }
      const index = photos.findIndex(value => value.id === photo.id);
      photos[index] = { ...photo, localUri, note: item.note || null };
      await updateNeedsAssessment(assessment.id, { photos });
      downloaded += 1;
      onProgress?.(downloaded);
    }
  }
  return downloaded;
}
