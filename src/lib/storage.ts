import { VaultImage } from './types';

const IDB_NAME = 'sora-vault';
const IDB_STORE = 'images';
const IDB_VERSION = 1;

function openImageDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB_NAME, IDB_VERSION);
    r.onupgradeneeded = () => {
      try {
        r.result.createObjectStore(IDB_STORE, { keyPath: '_key' });
      } catch {}
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function idbGetImages(): Promise<VaultImage[]> {
  try {
    const db = await openImageDB();
    return await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get('images');
      r.onsuccess = () => res(r.result && r.result.data ? r.result.data : []);
      r.onerror = () => rej(r.error);
    });
  } catch {
    try {
      const v = localStorage.getItem('sv_images');
      return v ? JSON.parse(v) : [];
    } catch {
      return [];
    }
  }
}

export async function idbSetImages(images: VaultImage[]): Promise<void> {
  try {
    const db = await openImageDB();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ _key: 'images', data: images.slice(-300) });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    try {
      localStorage.setItem('sv_images', JSON.stringify(images.slice(-200)));
    } catch {}
  }
}
