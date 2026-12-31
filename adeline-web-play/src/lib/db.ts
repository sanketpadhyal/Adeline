import type { SharedUserState, WebPlaylist } from '@shared/types';

const DB_NAME = 'adeline_web_db';
const DB_VERSION = 1;

export type PlaybackSnapshot = {
  queue: {
    id: string;
    videoId?: string;
    title: string;
    artistName: string;
    artworkUrl: string;
  }[];
  index: number;
  positionSec: number;
  durationSec?: number;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  volume: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('userState')) {
        db.createObjectStore('userState');
      }
      if (!db.objectStoreNames.contains('playlists')) {
        db.createObjectStore('playlists', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('playbackState')) {
        db.createObjectStore('playbackState');
      }
      if (!db.objectStoreNames.contains('apiCache')) {
        db.createObjectStore('apiCache');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPut(storeName: string, value: unknown, key?: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      if (key !== undefined) store.put(value, key);
      else store.put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    return;
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    return;
  }
}

export function loadUserState(ownerKey: string): Promise<SharedUserState | null> {
  return idbGet<SharedUserState>('userState', ownerKey);
}

export function saveUserState(state: SharedUserState): Promise<void> {
  return idbPut('userState', state, state.ownerKey);
}

export function loadPlaylists(): Promise<WebPlaylist[]> {
  return idbGetAll<WebPlaylist>('playlists');
}

export function savePlaylist(playlist: WebPlaylist): Promise<void> {
  return idbPut('playlists', playlist);
}

export function deletePlaylistById(id: string): Promise<void> {
  return idbDelete('playlists', id);
}

export function loadPlaybackSnapshot(): Promise<PlaybackSnapshot | null> {
  return idbGet<PlaybackSnapshot>('playbackState', 'current');
}

export function savePlaybackSnapshot(snapshot: PlaybackSnapshot): Promise<void> {
  return idbPut('playbackState', snapshot, 'current');
}

export async function getCachedApi<T>(key: string): Promise<T | null> {
  const entry = await idbGet<{ data: T; expiresAt: number }>('apiCache', key);
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry.data;
}

export function setCachedApi<T>(key: string, data: T, ttlMs: number): Promise<void> {
  return idbPut('apiCache', { data, expiresAt: Date.now() + ttlMs }, key);
}
