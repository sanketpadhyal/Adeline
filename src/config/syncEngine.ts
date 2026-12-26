import { getAuth } from '@react-native-firebase/auth';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { showTopToast } from '../ui/TopToast';
import { showSystemNotification } from '../../modules/stream-proxy';
import { classifyCloudError, fetchRemoteUserDoc, pushRemoteUserDoc } from './cloud';
import { buildRemotePayload, mergeWithRemote } from './merge';
import { createEmptyState, loadLocalState, saveLocalState } from './storage';
import {
  AUTO_SYNC_INTERVAL_MS,
  FOR_YOU_UNLOCK_PLAYS,
  MAX_ALBUM_HISTORY,
  MAX_LIKED_ITEMS,
  MAX_SEARCH_HISTORY,
  MAX_SONG_HISTORY,
  MAX_SYNC_HISTORY,
  type CachedSongEntry,
  type DownloadedSongEntry,
  type LocalUserState,
  type StoredAlbum,
  type StoredSong,
  type SyncHistoryEntry,
} from './types';

type Listener = () => void;

const listeners = new Set<Listener>();
const timeListeners = new Set<Listener>();
let state: LocalUserState = createEmptyState('guest');
let currentUid: string | null = null;
let initialized = false;
let initPromise: Promise<void> | null = null;
let syncInFlight: Promise<boolean> | null = null;

let appIsActive = AppState.currentState === 'active';
let musicIsPlaying = false;
let activeClockStartedAt: number | null = appIsActive ? Date.now() : null;
let carryMs = 0;
let timeFlushTimer: ReturnType<typeof setInterval> | null = null;
let autoSyncTimer: ReturnType<typeof setInterval> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: { remove(): void } | null = null;

function emit() {
  for (const listener of listeners) listener();
  for (const listener of timeListeners) listener();
}

function emitTimeOnly() {
  for (const listener of timeListeners) listener();
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void saveLocalState(state);
  }, 400);
}

function flushPersistNow() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  void saveLocalState(state);
}

function pushHistory(entry: Omit<SyncHistoryEntry, 'id'>) {
  const next: SyncHistoryEntry = {
    id: `${entry.at}-${Math.random().toString(36).slice(2, 7)}`,
    ...entry,
  };
  state = {
    ...state,
    syncHistory: [next, ...state.syncHistory].slice(0, MAX_SYNC_HISTORY),
  };
}

function formatPendingSummary(s: LocalUserState): string {
  const parts: string[] = [];
  if (s.dirtyCounts.plays > 0) parts.push(`${s.dirtyCounts.plays} plays`);
  if (s.dirtyCounts.albums > 0) parts.push(`${s.dirtyCounts.albums} albums`);
  if (s.dirtyCounts.likes > 0) parts.push(`${s.dirtyCounts.likes} likes`);
  if (s.dirtyCounts.searches > 0) parts.push(`${s.dirtyCounts.searches} searches`);
  if (s.pendingTimeDeltaSec >= 60) {
    const mins = Math.floor(s.pendingTimeDeltaSec / 60);
    parts.push(`${mins}m listening`);
  } else if (s.pendingTimeDeltaSec > 0) {
    parts.push(`${s.pendingTimeDeltaSec}s listening`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Profile updated';
}

function commitElapsedSeconds(persist = false) {
  const now = Date.now();
  const shouldCount = appIsActive || musicIsPlaying;
  if (activeClockStartedAt !== null) {
    const elapsed = Math.max(0, now - activeClockStartedAt) + carryMs;
    const wholeSec = Math.floor(elapsed / 1000);
    carryMs = elapsed % 1000;
    activeClockStartedAt = shouldCount ? now : null;
    if (wholeSec > 0) {
      const wasPending = state.syncPending;
      state = {
        ...state,
        timeSpentSec: state.timeSpentSec + wholeSec,
        pendingTimeDeltaSec: state.pendingTimeDeltaSec + wholeSec,
        syncPending: true,
      };
      if (wasPending) emitTimeOnly();
      else emit();
      if (persist) flushPersistNow();
      else schedulePersist();
      return;
    }
  }
  activeClockStartedAt = shouldCount ? now : null;
}

function handleAppStateChange(next: AppStateStatus) {
  const wasActive = appIsActive;
  appIsActive = next === 'active';
  commitElapsedSeconds(true);
  if (!wasActive && appIsActive) {
    void maybeAutoSync();
  }
}

function ensureTimers() {
  if (!appStateSub) {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
  if (!timeFlushTimer) {
    timeFlushTimer = setInterval(() => {
      if (appIsActive || musicIsPlaying) commitElapsedSeconds(false);
    }, 10_000);
  }
  if (!autoSyncTimer) {
    autoSyncTimer = setInterval(() => {
      void maybeAutoSync();
    }, 15 * 60 * 1000);
  }
}

function parseTimeMs(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : fallback;
}

export async function hydrateLocalStore(uid: string | null): Promise<void> {
  ensureTimers();
  const targetOwner = uid ?? 'guest';
  if (state.hydrated && state.ownerKey === targetOwner) return;
  const loaded = await loadLocalState(targetOwner);
  const user = uid ? getAuth().currentUser : null;
  const now = Date.now();
  state = {
    ...loaded,
    profile: {
      email: user?.email ?? loaded.profile.email,
      name: user?.displayName ?? loaded.profile.name,
      photoURL: user?.photoURL ?? loaded.profile.photoURL,
      joinedAt: parseTimeMs(user?.metadata.creationTime, loaded.profile.joinedAt),
      lastLoginAt: parseTimeMs(user?.metadata.lastSignInTime, now),
    },
    forYouUnlocked: loaded.forYouUnlocked || loaded.playedSongsHistory.length >= FOR_YOU_UNLOCK_PLAYS,
    hydrated: true,
  };
  emit();
}

export async function initializeUserStore(uid: string | null): Promise<void> {
  ensureTimers();
  const targetOwner = uid ?? 'guest';
  const changedOwner = currentUid !== uid || state.ownerKey !== targetOwner;
  currentUid = uid;

  if (initialized && !changedOwner) return;
  if (initPromise && !changedOwner) return initPromise;

  initPromise = (async () => {
    commitElapsedSeconds(false);
    const loaded = await loadLocalState(targetOwner);
    const user = uid ? getAuth().currentUser : null;
    const now = Date.now();
    state = {
      ...loaded,
      profile: {
        email: user?.email ?? loaded.profile.email,
        name: user?.displayName ?? loaded.profile.name,
        photoURL: user?.photoURL ?? loaded.profile.photoURL,
        joinedAt: parseTimeMs(user?.metadata.creationTime, loaded.profile.joinedAt),
        lastLoginAt: parseTimeMs(user?.metadata.lastSignInTime, now),
      },
      forYouUnlocked: loaded.forYouUnlocked || loaded.playedSongsHistory.length >= FOR_YOU_UNLOCK_PLAYS,
      hydrated: true,
    };
    initialized = true;
    emit();
    await saveLocalState(state);
    if (uid) {
      await syncWithCloud({ reason: 'login', notify: false });
    }
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
}

export async function maybeAutoSync(): Promise<void> {
  if (!currentUid || !state.syncPending) return;
  const last = state.lastSyncedAt ?? 0;
  if (Date.now() - last < AUTO_SYNC_INTERVAL_MS) return;
  await syncWithCloud({ reason: 'auto', notify: true });
}

export async function syncWithCloud(
  options: { reason?: 'manual' | 'auto' | 'login'; notify?: boolean } = {},
): Promise<boolean> {
  const { reason = 'manual', notify = true } = options;
  const uid = currentUid;
  if (!uid) {
    if (notify) showTopToast('Sign in with Google to sync with cloud');
    return false;
  }
  if (syncInFlight) return syncInFlight;

  commitElapsedSeconds(false);
  state = { ...state, syncStatus: 'syncing', lastError: null };
  emit();

  syncInFlight = (async () => {
    try {
      const remote = await fetchRemoteUserDoc(uid);
      const merged = remote ? mergeWithRemote(state, remote) : state;
      const shouldPush = !remote || state.syncPending || reason === 'manual';
      const now = Date.now();

      if (shouldPush) {
        const summary = formatPendingSummary(state);
        const payload = buildRemotePayload(merged, now);
        await pushRemoteUserDoc(uid, payload, remote?.lastLoginAt);
        state = {
          ...merged,
          pendingTimeDeltaSec: 0,
          pendingPlayDeltas: {},
          pendingAlbumDeltas: {},
          dirtyCounts: { plays: 0, albums: 0, likes: 0, searches: 0 },
          syncPending: false,
          syncStatus: 'synced',
          lastSyncedAt: now,
          lastError: null,
        };
        pushHistory({ at: now, status: 'synced', summary: remote ? summary : 'Initial cloud backup' });
        if (notify) {
          showTopToast('Cloud backup synced');
          showSystemNotification('Adeline Cloud Sync', `Synced: ${remote ? summary : 'Initial backup complete'}`);
        }
      } else {
        state = {
          ...merged,
          syncPending: false,
          syncStatus: 'synced',
          lastSyncedAt: merged.lastSyncedAt ?? now,
          lastError: null,
        };
      }
      emit();
      await saveLocalState(state);
      return true;
    } catch (err) {
      const kind = classifyCloudError(err);
      const rawDetail = err instanceof Error ? err.message : '';
      const now = Date.now();
      const message =
        kind === 'quota'
          ? 'Cloud daily limit hit — saved locally, will retry'
          : kind === 'offline'
            ? 'Cloud unavailable — saved locally, will retry'
            : kind === 'permission'
              ? 'Cloud permission blocked — publish latest Firestore rules'
              : kind === 'invalid'
                ? 'Sync data issue — saved locally'
                : __DEV__ && rawDetail
                  ? `Sync failed: ${rawDetail.slice(0, 72)}`
                  : 'Sync paused — saved locally, will retry';

      state = {
        ...state,
        syncPending: true,
        syncStatus: kind === 'quota' || kind === 'offline' ? 'pending' : 'failed',
        lastError: message,
      };
      pushHistory({
        at: now,
        status: kind === 'quota' || kind === 'offline' ? 'pending' : 'failed',
        summary:
          kind === 'quota'
            ? 'Quota full — queued locally'
            : kind === 'permission'
              ? 'Firestore rules need update'
              : 'Saved locally, waiting for server',
      });
      emit();
      await saveLocalState(state);
      if (notify) {
        showTopToast(message);
        showSystemNotification('Adeline Sync Pending', message);
      }
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export function setMusicPlayingForTimer(playing: boolean) {
  if (musicIsPlaying === playing) return;
  commitElapsedSeconds(true);
  musicIsPlaying = playing;
  activeClockStartedAt = appIsActive || musicIsPlaying ? Date.now() : null;
}

export function recordSongPlay(song: StoredSong, album?: { id: string; title: string }) {
  const now = Date.now();
  const prevIdx = state.playedSongsHistory.findIndex(item => item.id === song.id);
  let nextHistory = [...state.playedSongsHistory];
  if (prevIdx >= 0) {
    const existing = nextHistory[prevIdx];
    nextHistory.splice(prevIdx, 1);
    nextHistory.unshift({
      ...existing,
      ...song,
      playCount: existing.playCount + 1,
      lastPlayedAt: now,
      albumId: album?.id ?? existing.albumId,
      albumTitle: album?.title ?? existing.albumTitle,
    });
  } else {
    nextHistory.unshift({
      ...song,
      playCount: 1,
      lastPlayedAt: now,
      albumId: album?.id,
      albumTitle: album?.title,
    });
  }
  nextHistory = nextHistory.slice(0, MAX_SONG_HISTORY);

  state = {
    ...state,
    lastSongPlayed: { ...song, playedAt: now },
    playedSongsHistory: nextHistory,
    pendingPlayDeltas: {
      ...state.pendingPlayDeltas,
      [song.id]: (state.pendingPlayDeltas[song.id] ?? 0) + 1,
    },
    dirtyCounts: {
      ...state.dirtyCounts,
      plays: state.dirtyCounts.plays + 1,
    },
    syncPending: true,
    syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'pending',
    forYouUnlocked: state.forYouUnlocked || nextHistory.length >= FOR_YOU_UNLOCK_PLAYS,
  };
  emit();
  schedulePersist();
}

export function recordAlbumPlay(album: StoredAlbum) {
  const now = Date.now();
  const prevIdx = state.playedAlbumsHistory.findIndex(item => item.id === album.id);
  let nextAlbums = [...state.playedAlbumsHistory];
  if (prevIdx >= 0) {
    const existing = nextAlbums[prevIdx];
    nextAlbums.splice(prevIdx, 1);
    nextAlbums.unshift({
      ...existing,
      ...album,
      playCount: existing.playCount + 1,
      lastPlayedAt: now,
    });
  } else {
    nextAlbums.unshift({
      ...album,
      playCount: 1,
      lastPlayedAt: now,
    });
  }
  nextAlbums = nextAlbums.slice(0, MAX_ALBUM_HISTORY);

  state = {
    ...state,
    playedAlbumsHistory: nextAlbums,
    pendingAlbumDeltas: {
      ...state.pendingAlbumDeltas,
      [album.id]: (state.pendingAlbumDeltas[album.id] ?? 0) + 1,
    },
    dirtyCounts: {
      ...state.dirtyCounts,
      albums: state.dirtyCounts.albums + 1,
    },
    syncPending: true,
    syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'pending',
  };
  emit();
  schedulePersist();
}

export function isSongLiked(songId: string): boolean {
  return state.likedSongs.some(item => item.id === songId && item.liked);
}

export function toggleLikedSong(song: StoredSong): boolean {
  const now = Date.now();
  const existing = state.likedSongs.find(item => item.id === song.id);
  const nextLiked = !(existing?.liked ?? false);
  const filtered = state.likedSongs.filter(item => item.id !== song.id);
  state = {
    ...state,
    likedSongs: [{ ...song, liked: nextLiked, updatedAt: now }, ...filtered].slice(0, MAX_LIKED_ITEMS),
    dirtyCounts: { ...state.dirtyCounts, likes: state.dirtyCounts.likes + 1 },
    syncPending: true,
    syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'pending',
  };
  emit();
  schedulePersist();
  return nextLiked;
}

export function isAlbumLiked(albumId: string): boolean {
  return state.likedAlbums.some(item => item.id === albumId && item.liked);
}

export function toggleLikedAlbum(album: StoredAlbum): boolean {
  const now = Date.now();
  const existing = state.likedAlbums.find(item => item.id === album.id);
  const nextLiked = !(existing?.liked ?? false);
  const filtered = state.likedAlbums.filter(item => item.id !== album.id);
  state = {
    ...state,
    likedAlbums: [{ ...album, liked: nextLiked, updatedAt: now }, ...filtered].slice(0, MAX_LIKED_ITEMS),
    dirtyCounts: { ...state.dirtyCounts, likes: state.dirtyCounts.likes + 1 },
    syncPending: true,
    syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'pending',
  };
  emit();
  schedulePersist();
  return nextLiked;
}

export function recordSearchQuery(query: string) {
  const clean = query.trim();
  if (!clean) return;
  const now = Date.now();
  const filtered = state.searchHistory.filter(item => item.query.toLowerCase() !== clean.toLowerCase());
  state = {
    ...state,
    searchHistory: [{ query: clean, searchedAt: now }, ...filtered].slice(0, MAX_SEARCH_HISTORY),
    dirtyCounts: { ...state.dirtyCounts, searches: state.dirtyCounts.searches + 1 },
    syncPending: true,
    syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'pending',
  };
  emit();
  schedulePersist();
}

export function upsertDownloadedSong(entry: DownloadedSongEntry) {
  const filtered = state.downloads.filter(item => item.id !== entry.id);
  state = { ...state, downloads: [entry, ...filtered] };
  emit();
  schedulePersist();
}

export function removeDownloadedSong(songId: string) {
  state = { ...state, downloads: state.downloads.filter(item => item.id !== songId) };
  emit();
  schedulePersist();
}

export function getDownloadedSong(songId: string): DownloadedSongEntry | undefined {
  return state.downloads.find(item => item.id === songId);
}

export const MAX_CACHED_SONGS = 150;

export function upsertCachedSong(entry: CachedSongEntry): CachedSongEntry[] {
  const filtered = state.cachedSongs.filter(item => item.id !== entry.id);
  const next = [entry, ...filtered];
  const evicted = next.slice(MAX_CACHED_SONGS);
  state = { ...state, cachedSongs: next.slice(0, MAX_CACHED_SONGS) };
  emit();
  schedulePersist();
  return evicted;
}

export function removeCachedSong(songId: string) {
  state = { ...state, cachedSongs: state.cachedSongs.filter(item => item.id !== songId) };
  emit();
  schedulePersist();
}

export function clearAllCachedSongs() {
  state = { ...state, cachedSongs: [] };
  emit();
  flushPersistNow();
}

export function getCachedSong(songId: string): CachedSongEntry | undefined {
  return state.cachedSongs.find(item => item.id === songId);
}

export function getUserState(): LocalUserState {
  return state;
}

function subscribeUserData(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribeTimeSpent(listener: () => void): () => void {
  timeListeners.add(listener);
  return () => {
    timeListeners.delete(listener);
  };
}

function getTimeSpentSnapshot(): number {
  return state.timeSpentSec;
}

export function useUserData(): LocalUserState {
  return useSyncExternalStore(subscribeUserData, getUserState, getUserState);
}

export function useTimeSpentSec(): number {
  return useSyncExternalStore(subscribeTimeSpent, getTimeSpentSnapshot, getTimeSpentSnapshot);
}

export function formatDurationCompact(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
