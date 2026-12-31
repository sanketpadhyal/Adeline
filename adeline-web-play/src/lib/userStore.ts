import { useSyncExternalStore } from 'react';
import type { User } from 'firebase/auth';
import { buildRemotePayload, mergeWithRemote } from '@shared/merge';
import {
  FOR_YOU_UNLOCK_PLAYS,
  MAX_ALBUM_HISTORY,
  MAX_LIKED_ITEMS,
  MAX_SEARCH_HISTORY,
  MAX_SONG_HISTORY,
  MAX_SYNC_HISTORY,
  type SharedUserState,
  type StoredAlbum,
  type StoredSong,
  type WebPlaylist,
} from '@shared/types';
import {
  deletePlaylistById,
  loadPlaylists,
  loadUserState,
  savePlaylist,
  saveUserState,
} from './db';
import { fetchRemoteUserDoc, pushRemoteUserDoc } from './firebase';
import { toUserErrorMessage } from './friendlyError';

function createEmptyState(ownerKey: string): SharedUserState {
  const now = Date.now();
  return {
    ownerKey,
    profile: {
      email: null,
      name: null,
      photoURL: null,
      joinedAt: now,
      lastLoginAt: now,
    },
    lastSongPlayed: null,
    playedSongsHistory: [],
    playedAlbumsHistory: [],
    timeSpentSec: 0,
    pendingTimeDeltaSec: 0,
    pendingPlayDeltas: {},
    pendingAlbumDeltas: {},
    likedSongs: [],
    likedAlbums: [],
    searchHistory: [],
    syncPending: false,
    syncStatus: 'idle',
    lastSyncedAt: null,
    lastError: null,
    syncHistory: [],
    forYouUnlocked: false,
    dirtyCounts: {
      plays: 0,
      albums: 0,
      likes: 0,
      searches: 0,
    },
  };
}

let state: SharedUserState = createEmptyState('guest');
let playlists: WebPlaylist[] = [];
let currentUid: string | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight: Promise<boolean> | null = null;

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void saveUserState(state);
  }, 350);
}

export function subscribeUserStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUserStore(): SharedUserState {
  return useSyncExternalStore(subscribeUserStore, () => state, () => state);
}

export function usePlaylists(): WebPlaylist[] {
  return useSyncExternalStore(subscribeUserStore, () => playlists, () => playlists);
}

export async function hydrateUserStore(user: User | null): Promise<void> {
  const ownerKey = user ? user.uid : 'guest';
  currentUid = user ? user.uid : null;

  const [savedState, savedPlaylists] = await Promise.all([
    loadUserState(ownerKey),
    loadPlaylists(),
  ]);

  playlists = savedPlaylists.sort((a, b) => b.updatedAt - a.updatedAt);

  if (savedState) {
    state = savedState;
  } else {
    state = createEmptyState(ownerKey);
  }

  if (user) {
    const now = Date.now();
    state = {
      ...state,
      ownerKey: user.uid,
      profile: {
        email: user.email ?? state.profile.email,
        name: user.displayName ?? state.profile.name,
        photoURL: user.photoURL ?? state.profile.photoURL,
        joinedAt: state.profile.joinedAt || now,
        lastLoginAt: now,
      },
    };
  }

  emit();
  schedulePersist();

  if (user) {
    await syncNow();
  }
}

export async function syncNow(): Promise<boolean> {
  if (!currentUid) return false;
  if (syncInFlight) return syncInFlight;

  const uid = currentUid;
  syncInFlight = (async () => {
    state = { ...state, syncStatus: 'syncing', lastError: null };
    emit();

    try {
      const remote = await fetchRemoteUserDoc(uid);
      if (currentUid !== uid) return false;

      if (remote) {
        state = mergeWithRemote(state, remote);
      }

      const now = Date.now();
      const payload = buildRemotePayload(state, now);
      await pushRemoteUserDoc(uid, payload, remote?.lastLoginAt);
      if (currentUid !== uid) return false;

      state = {
        ...state,
        syncPending: false,
        syncStatus: 'synced',
        lastSyncedAt: now,
        pendingTimeDeltaSec: 0,
        pendingPlayDeltas: {},
        pendingAlbumDeltas: {},
        dirtyCounts: { plays: 0, albums: 0, likes: 0, searches: 0 },
        syncHistory: [
          {
            id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
            at: now,
            status: 'synced' as const,
            summary: 'Synced with Adeline Cloud',
          },
          ...state.syncHistory,
        ].slice(0, MAX_SYNC_HISTORY),
      };
      emit();
      void saveUserState(state);
      return true;
    } catch (error) {
      const msg = toUserErrorMessage(error, 'Unable to sync right now. Your data is safe on this device.');
      const now = Date.now();
      state = {
        ...state,
        syncPending: true,
        syncStatus: 'failed',
        lastError: msg,
        syncHistory: [
          {
            id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
            at: now,
            status: 'failed' as const,
            summary: msg,
          },
          ...state.syncHistory,
        ].slice(0, MAX_SYNC_HISTORY),
      };
      emit();
      void saveUserState(state);
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export function recordSongPlay(song: StoredSong) {
  const now = Date.now();
  const prev = state.playedSongsHistory.find((s) => s.id === song.id);
  const updatedEntry = {
    ...song,
    playCount: (prev?.playCount ?? 0) + 1,
    lastPlayedAt: now,
  };
  const nextHistory = [
    updatedEntry,
    ...state.playedSongsHistory.filter((s) => s.id !== song.id),
  ].slice(0, MAX_SONG_HISTORY);

  state = {
    ...state,
    lastSongPlayed: { ...song, playedAt: now },
    playedSongsHistory: nextHistory,
    pendingPlayDeltas: {
      ...state.pendingPlayDeltas,
      [song.id]: (state.pendingPlayDeltas[song.id] ?? 0) + 1,
    },
    forYouUnlocked: state.forYouUnlocked || nextHistory.length >= FOR_YOU_UNLOCK_PLAYS,
    syncPending: true,
    syncStatus: currentUid ? 'pending' : state.syncStatus,
    dirtyCounts: {
      ...state.dirtyCounts,
      plays: state.dirtyCounts.plays + 1,
    },
  };
  emit();
  schedulePersist();
}

export function recordAlbumPlay(album: StoredAlbum) {
  const now = Date.now();
  const prev = state.playedAlbumsHistory.find((a) => a.id === album.id);
  const updated = {
    ...album,
    playCount: (prev?.playCount ?? 0) + 1,
    lastPlayedAt: now,
  };
  const nextHistory = [
    updated,
    ...state.playedAlbumsHistory.filter((a) => a.id !== album.id),
  ].slice(0, MAX_ALBUM_HISTORY);

  state = {
    ...state,
    playedAlbumsHistory: nextHistory,
    pendingAlbumDeltas: {
      ...state.pendingAlbumDeltas,
      [album.id]: (state.pendingAlbumDeltas[album.id] ?? 0) + 1,
    },
    syncPending: true,
    syncStatus: currentUid ? 'pending' : state.syncStatus,
    dirtyCounts: {
      ...state.dirtyCounts,
      albums: state.dirtyCounts.albums + 1,
    },
  };
  emit();
  schedulePersist();
}

export function toggleLikedSong(song: StoredSong) {
  const now = Date.now();
  const existing = state.likedSongs.find((s) => s.id === song.id);
  const nextLiked = !(existing?.liked ?? false);
  const entry = {
    ...song,
    liked: nextLiked,
    updatedAt: now,
  };
  const nextList = [entry, ...state.likedSongs.filter((s) => s.id !== song.id)].slice(0, MAX_LIKED_ITEMS);

  state = {
    ...state,
    likedSongs: nextList,
    syncPending: true,
    syncStatus: currentUid ? 'pending' : state.syncStatus,
    dirtyCounts: {
      ...state.dirtyCounts,
      likes: state.dirtyCounts.likes + 1,
    },
  };
  emit();
  schedulePersist();
  if (currentUid) void syncNow();
}

export function toggleLikedAlbum(album: StoredAlbum) {
  const now = Date.now();
  const existing = state.likedAlbums.find((a) => a.id === album.id);
  const nextLiked = !(existing?.liked ?? false);
  const entry = {
    ...album,
    liked: nextLiked,
    updatedAt: now,
  };
  const nextList = [entry, ...state.likedAlbums.filter((a) => a.id !== album.id)].slice(0, MAX_LIKED_ITEMS);

  state = {
    ...state,
    likedAlbums: nextList,
    syncPending: true,
    syncStatus: currentUid ? 'pending' : state.syncStatus,
    dirtyCounts: {
      ...state.dirtyCounts,
      likes: state.dirtyCounts.likes + 1,
    },
  };
  emit();
  schedulePersist();
  if (currentUid) void syncNow();
}

export function recordSearchQuery(query: string) {
  const clean = query.trim();
  if (!clean) return;
  const now = Date.now();
  const next = [
    { query: clean, searchedAt: now },
    ...state.searchHistory.filter((item) => item.query.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_SEARCH_HISTORY);

  state = {
    ...state,
    searchHistory: next,
    syncPending: true,
    syncStatus: currentUid ? 'pending' : state.syncStatus,
    dirtyCounts: {
      ...state.dirtyCounts,
      searches: state.dirtyCounts.searches + 1,
    },
  };
  emit();
  schedulePersist();
}

export function addListeningSeconds(seconds: number) {
  if (seconds <= 0) return;
  state = {
    ...state,
    timeSpentSec: state.timeSpentSec + seconds,
    pendingTimeDeltaSec: state.pendingTimeDeltaSec + seconds,
    syncPending: true,
  };
  schedulePersist();
}

export async function createPlaylist(name: string, description = ''): Promise<WebPlaylist> {
  const now = Date.now();
  const playlist: WebPlaylist = {
    id: `pl-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'Untitled Playlist',
    description: description.trim(),
    songs: [],
    createdAt: now,
    updatedAt: now,
  };
  playlists = [playlist, ...playlists];
  emit();
  await savePlaylist(playlist);
  return playlist;
}

export async function addSongToPlaylist(playlistId: string, song: StoredSong): Promise<void> {
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return;
  if (target.songs.some((s) => s.id === song.id)) return;
  const updated: WebPlaylist = {
    ...target,
    songs: [...target.songs, song],
    updatedAt: Date.now(),
  };
  playlists = playlists.map((p) => (p.id === playlistId ? updated : p));
  emit();
  await savePlaylist(updated);
}

export async function removeSongFromPlaylist(playlistId: string, songId: string): Promise<void> {
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return;
  const updated: WebPlaylist = {
    ...target,
    songs: target.songs.filter((s) => s.id !== songId),
    updatedAt: Date.now(),
  };
  playlists = playlists.map((p) => (p.id === playlistId ? updated : p));
  emit();
  await savePlaylist(updated);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  playlists = playlists.filter((p) => p.id !== playlistId);
  emit();
  await deletePlaylistById(playlistId);
}
