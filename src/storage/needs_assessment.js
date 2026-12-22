import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import uuid from 'react-native-uuid';
import { NEEDS_ASSESSMENT } from './types/needs_assessment';

const STORAGE_KEY = '@needs_assessment_list';

export async function getNeedsAssessments() {
  const value = await AsyncStorage.getItem(STORAGE_KEY);
  return value ? JSON.parse(value) : [];
}

export async function getNeedsAssessmentById(id) {
  return (await getNeedsAssessments()).find(item => item.id === id) || null;
}

export async function addNeedsAssessment(company) {
  const list = await getNeedsAssessments();
  const id = String(uuid.v4());
  list.push({ ...NEEDS_ASSESSMENT, id, company });
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return id;
}

export async function updateNeedsAssessment(id, fields) {
  const list = await getNeedsAssessments();
  const index = list.findIndex(item => item.id === id);
  if (index < 0) return null;
  list[index] = { ...list[index], ...fields };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list[index];
}

export async function removeNeedsAssessment(id) {
  const list = await getNeedsAssessments();
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list.filter(item => item.id !== id)));
  try {
    await FileSystem.deleteAsync(
      `${FileSystem.documentDirectory}reports/${id}/needs-assessment`,
      { idempotent: true },
    );
  } catch {
    // The report is already removed from local storage; cached files can be
    // discarded later if the filesystem is temporarily unavailable.
  }
}

export async function replaceAllNeedsAssessments(list) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export function mapRemoteNeedsAssessment(remote, manifest = [], local = null) {
  const photosById = new Map((local?.photos || []).map(item => [item.id, item]));
  return {
    ...NEEDS_ASSESSMENT,
    ...remote,
    company: remote.company || null,
    equipament: remote.equipament || null,
    remote_updated_at: remote.updated_at || null,
    baseMedia: manifest.map(item => ({
      id: item.id, object_key: item.object_key, updated_at: item.updated_at,
    })),
    photos: manifest.filter(item => item.type === 'photo').map(item => {
      const previous = photosById.get(item.id);
      return {
        id: item.id,
        group: item.group,
        localUri: previous?.objectKey === item.object_key && (!previous.version || previous.version === item.updated_at)
          ? previous.localUri : null,
        objectKey: item.object_key,
        version: item.updated_at,
        uploadStatus: 'uploaded',
        contentType: item.content_type,
        sizeBytes: item.size_bytes,
        note: item.note || null,
      };
    }),
  };
}
