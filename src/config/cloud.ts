import {
  doc,
  getDoc,
  getFirestore,
  setDoc,
  Timestamp,
} from '@react-native-firebase/firestore';
import type { RemoteUserDoc } from './types';

function toFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toMillis(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (value as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : fallback;
  }
  return fallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sanitizeForFirestore<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter(item => item !== undefined)
      .map(item => sanitizeForFirestore(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

export type CloudErrorKind = 'quota' | 'offline' | 'permission' | 'invalid' | 'unknown';

export function classifyCloudError(err: unknown): CloudErrorKind {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const message = String((err as { message?: string })?.message ?? '').toLowerCase();
  if (code.includes('resource-exhausted') || message.includes('quota')) return 'quota';
  if (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    message.includes('network') ||
    message.includes('offline')
  ) {
    return 'offline';
  }
  if (code.includes('permission-denied')) return 'permission';
  if (code.includes('invalid-argument') || message.includes('unsupported field value')) return 'invalid';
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
    lastSongPlayed: isPlainObject(data.lastSongPlayed) ? (data.lastSongPlayed as RemoteUserDoc['lastSongPlayed']) : null,
    playedSongsHistory: Array.isArray(data.playedSongsHistory) ? data.playedSongsHistory : [],
    playedAlbumsHistory: Array.isArray(data.playedAlbumsHistory) ? data.playedAlbumsHistory : [],
    timeSpentSec: Math.max(0, Math.floor(toFiniteNumber(data.timeSpentSec, 0))),
    likedSongs: Array.isArray(data.likedSongs) ? data.likedSongs : [],
    likedAlbums: Array.isArray(data.likedAlbums) ? data.likedAlbums : [],
    searchHistory: Array.isArray(data.searchHistory) ? data.searchHistory : [],
    lastSyncedAt: data.lastSyncedAt ? toMillis(data.lastSyncedAt, now) : null,
  };
}

export async function pushRemoteUserDoc(
  uid: string,
  payload: RemoteUserDoc,
  remoteLastLoginAt?: number,
): Promise<void> {
  const db = getFirestore();
  const ref = doc(db, 'users', uid);
  const now = Date.now();
  const rawJoined = toMillis(payload.joinedAt, now);
  const rawLastLogin = Math.max(toMillis(payload.lastLoginAt, now), remoteLastLoginAt ?? 0);
  const safeLastLoginMs = Math.max(rawJoined, Math.min(rawLastLogin, now));
  const safeCreatedMs = Math.min(rawJoined, safeLastLoginMs);
  const safeSyncedMs = Math.min(toMillis(payload.lastSyncedAt, now), now);

  const sanitized = sanitizeForFirestore({
    email: payload.email ?? null,
    name: payload.name ?? null,
    photoURL: payload.photoURL ?? null,
    createdAt: Timestamp.fromMillis(safeCreatedMs),
    lastLoginAt: Timestamp.fromMillis(safeLastLoginMs),
    lastSongPlayed: payload.lastSongPlayed ?? null,
    playedSongsHistory: payload.playedSongsHistory,
    playedAlbumsHistory: payload.playedAlbumsHistory,
    timeSpentSec: Math.max(0, Math.floor(toFiniteNumber(payload.timeSpentSec, 0))),
    likedSongs: payload.likedSongs,
    likedAlbums: payload.likedAlbums,
    searchHistory: payload.searchHistory,
    lastSyncedAt: Timestamp.fromMillis(safeSyncedMs),
  });

  await setDoc(ref, sanitized, { merge: true });
}
