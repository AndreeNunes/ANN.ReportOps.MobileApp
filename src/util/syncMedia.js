import * as FileSystem from 'expo-file-system/legacy';

// Replaces a valid offline file only after its replacement has downloaded fully.
export async function downloadLocalFile(url, destination, expectedSize) {
  const temporary = `${destination}.download`;
  try {
    const result = await FileSystem.downloadAsync(url, temporary);
    const info = await FileSystem.getInfoAsync(temporary, { size: true });
    if (result.status !== 200 || !info.exists || !info.size ||
        (expectedSize && info.size !== Number(expectedSize))) {
      throw new Error('Download incompleto. Tente sincronizar novamente.');
    }
    await FileSystem.moveAsync({ from: temporary, to: destination });
  } finally {
    await FileSystem.deleteAsync(temporary, { idempotent: true });
  }
}

export async function mapSyncItems(items, concurrency, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try { results[index] = { status: 'fulfilled', value: await mapper(items[index], index) }; }
      catch (reason) { results[index] = { status: 'rejected', reason }; }
    }
  });
  await Promise.all(workers);
  return results;
}
