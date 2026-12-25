import AsyncStorage from '@react-native-async-storage/async-storage';

type CacheEntry<T> = {
  value: T;
  createdAt: number;
  expiresAt: number;
};

const MAX_ENTRIES = 64;
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const store = new Map<string, CacheEntry<unknown>>();

function evictOverflow() {
  while (store.size > MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

export function getCached<T>(key: string, allowStale = false): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (!allowStale && entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  store.delete(key);
  store.set(key, entry);
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  const now = Date.now();
  if (store.has(key)) store.delete(key);
  store.set(key, {
    value,
    createdAt: now,
    expiresAt: now + ttlMs,
  });
  evictOverflow();
}

export function isCacheFresh(key: string): boolean {
  const entry = store.get(key);
  return Boolean(entry && entry.expiresAt > Date.now());
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function getCacheStats(): { entries: number; maxEntries: number } {
  return { entries: store.size, maxEntries: MAX_ENTRIES };
}

export async function getPersistentCached<T>(key: string, maxAgeMs = 24 * 60 * 60 * 1000): Promise<T | null> {
  const memoryValue = getCached<T>(key);
  if (memoryValue) return memoryValue;
  try {
    const raw = await AsyncStorage.getItem(`@adeline/feed-cache:${key}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { value?: T; createdAt?: number };
    if (entry.createdAt === undefined || Date.now() - entry.createdAt > maxAgeMs || entry.value === undefined) {
      await AsyncStorage.removeItem(`@adeline/feed-cache:${key}`);
      return null;
    }
    setCached(key, entry.value, maxAgeMs - (Date.now() - entry.createdAt));
    return entry.value;
  } catch {
    return null;
  }
}

export async function setPersistentCached<T>(key: string, value: T, ttlMs = 24 * 60 * 60 * 1000): Promise<void> {
  setCached(key, value, ttlMs);
  try {
    await AsyncStorage.setItem(`@adeline/feed-cache:${key}`, JSON.stringify({ value, createdAt: Date.now() }));
  } catch {
    return;
  }
}
