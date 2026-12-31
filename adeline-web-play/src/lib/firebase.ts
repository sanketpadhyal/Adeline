import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import type { RemoteUserDoc } from '@shared/types';

const firebaseConfig = {
  apiKey: 'AIzaSyD4hOz-PVPIW164OmRXEac4OFqG8b0HZsc',
  authDomain: 'adeline-music.firebaseapp.com',
  projectId: 'adeline-music',
  storageBucket: 'adeline-music.firebasestorage.app',
  messagingSenderId: '199646726268',
  appId: '1:199646726268:web:75fd53294526978288e1f9',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function observeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

const EMAIL_LINK_STORAGE_KEY = 'adeline_email_link_address';
const PROD_ORIGIN = 'https://music.sanketpadhyal.site';

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function sendEmailSignInLink(email: string): Promise<void> {
  const clean = email.trim();
  const baseOrigin =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? PROD_ORIGIN
      : window.location.origin;
  const continueUrl = `${baseOrigin}/?email=${encodeURIComponent(clean)}`;
  await sendSignInLinkToEmail(auth, clean, {
    url: continueUrl,
    handleCodeInApp: true,
  });
  localStorage.setItem(EMAIL_LINK_STORAGE_KEY, clean);
}

export async function completeEmailLinkSignIn(): Promise<boolean> {
  if (!isSignInWithEmailLink(auth, window.location.href)) return false;
  const urlEmail = new URLSearchParams(window.location.search).get('email')?.trim() ?? '';
  let email = localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || urlEmail;
  if (!email) {
    email = window.prompt('Confirm your email address to complete sign-in:')?.trim() ?? '';
  }
  if (!email) return false;
  await signInWithEmailLink(auth, email, window.location.href);
  localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  window.history.replaceState({}, document.title, window.location.pathname);
  return true;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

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
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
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

export async function fetchRemoteUserDoc(uid: string): Promise<RemoteUserDoc | null> {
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
    lastSongPlayed: isPlainObject(data.lastSongPlayed)
      ? (data.lastSongPlayed as RemoteUserDoc['lastSongPlayed'])
      : null,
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
