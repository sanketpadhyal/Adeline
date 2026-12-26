import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LocalUserState } from './types';

const STORAGE_PREFIX = '@adeline/user-state:v1:';
const LAST_OWNER_KEY = '@adeline/last-owner:v1';

export function createEmptyState(ownerKey: string): LocalUserState {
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
    downloads: [],
    cachedSongs: [],
    syncPending: false,
    syncStatus: 'idle',
    lastSyncedAt: null,
    lastError: null,
    syncHistory: [],
    forYouUnlocked: false,
    hydrated: false,
    dirtyCounts: {
      plays: 0,
      albums: 0,
      likes: 0,
      searches: 0,
    },
  };
}

export async function loadLocalState(ownerKey: string): Promise<LocalUserState> {
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_PREFIX}${ownerKey}`);
    if (!raw) return createEmptyState(ownerKey);
    const parsed = JSON.parse(raw) as Partial<LocalUserState>;
    const base = createEmptyState(ownerKey);
    return {
      ...base,
      ...parsed,
      ownerKey,
      profile: {
        ...base.profile,
        ...(parsed.profile ?? {}),
      },
      playedSongsHistory: Array.isArray(parsed.playedSongsHistory) ? parsed.playedSongsHistory : [],
      playedAlbumsHistory: Array.isArray(parsed.playedAlbumsHistory) ? parsed.playedAlbumsHistory : [],
      likedSongs: Array.isArray(parsed.likedSongs) ? parsed.likedSongs : [],
      likedAlbums: Array.isArray(parsed.likedAlbums) ? parsed.likedAlbums : [],
      searchHistory: Array.isArray(parsed.searchHistory) ? parsed.searchHistory : [],
      downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
      cachedSongs: Array.isArray(parsed.cachedSongs) ? parsed.cachedSongs : [],
      pendingPlayDeltas: parsed.pendingPlayDeltas && typeof parsed.pendingPlayDeltas === 'object' ? parsed.pendingPlayDeltas : {},
      pendingAlbumDeltas: parsed.pendingAlbumDeltas && typeof parsed.pendingAlbumDeltas === 'object' ? parsed.pendingAlbumDeltas : {},
      syncHistory: Array.isArray(parsed.syncHistory) ? parsed.syncHistory.slice(0, 4) : [],
      dirtyCounts: {
        plays: parsed.dirtyCounts?.plays ?? 0,
        albums: parsed.dirtyCounts?.albums ?? 0,
        likes: parsed.dirtyCounts?.likes ?? 0,
        searches: parsed.dirtyCounts?.searches ?? 0,
      },
      timeSpentSec: typeof parsed.timeSpentSec === 'number' && Number.isFinite(parsed.timeSpentSec) ? parsed.timeSpentSec : 0,
      pendingTimeDeltaSec: typeof parsed.pendingTimeDeltaSec === 'number' && Number.isFinite(parsed.pendingTimeDeltaSec) ? parsed.pendingTimeDeltaSec : 0,
      forYouUnlocked: Boolean(parsed.forYouUnlocked) || (Array.isArray(parsed.playedSongsHistory) && parsed.playedSongsHistory.length >= 2),
    };
  } catch {
    return createEmptyState(ownerKey);
  }
}

export async function saveLocalState(state: LocalUserState): Promise<void> {
  try {
    await AsyncStorage.setItem(`${STORAGE_PREFIX}${state.ownerKey}`, JSON.stringify(state));
    await AsyncStorage.setItem(LAST_OWNER_KEY, state.ownerKey);
  } catch {
    return;
  }
}

export async function loadLastOwnerKey(): Promise<string> {
  try {
    const key = await AsyncStorage.getItem(LAST_OWNER_KEY);
    return key || 'guest';
  } catch {
    return 'guest';
  }
}
