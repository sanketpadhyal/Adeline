import {
  doc,
  getDoc,
  getFirestore,
  setDoc,
  Timestamp,
} from '@react-native-firebase/firestore';
import type { RemoteUserDoc } from './types';

function toMillis(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export type CloudErrorKind = 'quota' | 'offline' | 'permission' | 'unknown';

export function classifyCloudError(err: unknown): CloudErrorKind {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const message = String((err as { message?: string })?.message ?? '').toLowerCase();
  if (code.includes('resource-exhausted') || message.includes('quota')) return 'quota';
  if (code.includes('unavailable') || code.includes('deadline-exceeded') || message.includes('network') || message.includes('offline')) {
    return 'offline';
  }
  if (code.includes('permission-denied')) return 'permission';
  return 'unknown';
}

export async function fetchRemoteUserDoc(uid: string): Promise<RemoteUserDoc | null> {
  const db = getFirestore();
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data() ?? {};
  const now = Date.now();
  return {
    email: typeof data.email === 'string' ? data.email : null,
    name: typeof data.name === 'string' ? data.name : null,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    joinedAt: toMillis(data.createdAt, now),
    lastLoginAt: toMillis(data.lastLoginAt, now),
    lastSongPlayed: data.lastSongPlayed && typeof data.lastSongPlayed === 'object' ? data.lastSongPlayed : null,
    playedSongsHistory: Array.isArray(data.playedSongsHistory) ? data.playedSongsHistory : [],
    playedAlbumsHistory: Array.isArray(data.playedAlbumsHistory) ? data.playedAlbumsHistory : [],
    timeSpentSec: typeof data.timeSpentSec === 'number' && Number.isFinite(data.timeSpentSec) ? data.timeSpentSec : 0,
    likedSongs: Array.isArray(data.likedSongs) ? data.likedSongs : [],
    likedAlbums: Array.isArray(data.likedAlbums) ? data.likedAlbums : [],
    searchHistory: Array.isArray(data.searchHistory) ? data.searchHistory : [],
    lastSyncedAt: data.lastSyncedAt ? toMillis(data.lastSyncedAt, now) : null,
  };
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

export async function pushRemoteUserDoc(uid: string, payload: RemoteUserDoc): Promise<void> {
  const db = getFirestore();
  const ref = doc(db, 'users', uid);
  const safeCreatedAt = Timestamp.fromMillis(Math.min(payload.joinedAt, Date.now()));
  const safeLastLoginAt = Timestamp.fromMillis(Math.min(Math.max(payload.lastLoginAt, payload.joinedAt), Date.now()));
  await setDoc(
    ref,
    stripUndefined({
      email: payload.email,
      name: payload.name,
      photoURL: payload.photoURL,
      createdAt: safeCreatedAt,
      lastLoginAt: safeLastLoginAt,
      lastSongPlayed: payload.lastSongPlayed,
      playedSongsHistory: payload.playedSongsHistory,
      playedAlbumsHistory: payload.playedAlbumsHistory,
      timeSpentSec: payload.timeSpentSec,
      likedSongs: payload.likedSongs,
      likedAlbums: payload.likedAlbums,
      searchHistory: payload.searchHistory,
      lastSyncedAt: Timestamp.fromMillis(payload.lastSyncedAt ?? Date.now()),
    }),
    { merge: true },
  );
}
