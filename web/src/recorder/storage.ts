export type Part = { name: string; bytes: Uint8Array<ArrayBuffer>; local: boolean; shared?: string };
const limit = 200_000_000;

export const storage = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('crater-lake-recordings', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('parts', { keyPath: 'name' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function change(write: (parts: IDBObjectStore) => void) {
  const database = await storage;
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('parts', 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    write(transaction.objectStore('parts'));
  });
}

export function keep(part: Part) {
  return change((parts) => {
    parts.put(part);
    const request = parts.openCursor();
    const entries: { name: string; size: number }[] = [];
    let size = 0;
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const entry: Part = cursor.value;
        size += entry.bytes.byteLength;
        entries.push({ name: entry.name, size: entry.bytes.byteLength });
        cursor.continue();
      } else {
        for (const entry of entries) {
          if (size <= limit) break;
          parts.delete(entry.name);
          size -= entry.size;
        }
      }
    };
  });
}

export const sent = (recording: Part[]) => change((parts) => {
  for (const part of recording) parts.delete(part.name);
});

export async function kept(): Promise<Part[]> {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('parts').objectStore('parts').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function count(): Promise<number> {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('parts').objectStore('parts').count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function pending(): Promise<string[]> {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const request = database.transaction('parts').objectStore('parts').openCursor();
    const sessions = new Set<string>();
    request.onsuccess = () => {
      const cursor = request.result;
      const part: Part | undefined = cursor?.value;
      if (part?.shared) sessions.add(part.shared);
      if (cursor) cursor.continue();
      else resolve([...sessions]);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function recording(session: string): Promise<Part[]> {
  const database = await storage;
  return new Promise((resolve, reject) => {
    const range = IDBKeyRange.bound(session + '/', session + '/\uffff');
    const request = database.transaction('parts').objectStore('parts').getAll(range);
    request.onsuccess = () => resolve(request.result.filter((part: Part) => part.shared === session));
    request.onerror = () => reject(request.error);
  });
}
