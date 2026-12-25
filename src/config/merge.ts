import {
  FOR_YOU_UNLOCK_PLAYS,
  MAX_ALBUM_HISTORY,
  MAX_CLOUD_ALBUMS,
  MAX_CLOUD_SEARCHES,
  MAX_CLOUD_SONGS,
  MAX_LIKED_ITEMS,
  MAX_SEARCH_HISTORY,
  MAX_SONG_HISTORY,
  type LikedAlbumEntry,
  type LikedSongEntry,
  type LocalUserState,
  type PlayedAlbumEntry,
  type PlayedSongEntry,
  type RemoteUserDoc,
  type SearchHistoryEntry,
} from './types';

function mergePlayedSongs(
  local: PlayedSongEntry[],
  remote: PlayedSongEntry[],
  pendingDeltas: Record<string, number>,
): PlayedSongEntry[] {
  const map = new Map<string, PlayedSongEntry>();

  for (const item of remote) {
    if (!item?.id) continue;
    map.set(item.id, { ...item });
  }

  for (const item of local) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    const delta = pendingDeltas[item.id] ?? 0;
    if (!prev) {
      map.set(item.id, { ...item });
      continue;
    }
    const baseCount = Math.max(prev.playCount, item.playCount - delta);
    map.set(item.id, {
      ...(item.lastPlayedAt >= prev.lastPlayedAt ? item : prev),
      playCount: Math.max(item.playCount, baseCount + delta),
      lastPlayedAt: Math.max(prev.lastPlayedAt, item.lastPlayedAt),
    });
  }

  return Array.from(map.values())
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, MAX_SONG_HISTORY);
}

function mergePlayedAlbums(
  local: PlayedAlbumEntry[],
  remote: PlayedAlbumEntry[],
  pendingDeltas: Record<string, number>,
): PlayedAlbumEntry[] {
  const map = new Map<string, PlayedAlbumEntry>();

  for (const item of remote) {
    if (!item?.id) continue;
    map.set(item.id, { ...item });
  }

  for (const item of local) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    const delta = pendingDeltas[item.id] ?? 0;
    if (!prev) {
      map.set(item.id, { ...item });
      continue;
    }
    const baseCount = Math.max(prev.playCount, item.playCount - delta);
    map.set(item.id, {
      ...(item.lastPlayedAt >= prev.lastPlayedAt ? item : prev),
      playCount: Math.max(item.playCount, baseCount + delta),
      lastPlayedAt: Math.max(prev.lastPlayedAt, item.lastPlayedAt),
    });
  }

  return Array.from(map.values())
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, MAX_ALBUM_HISTORY);
}

function mergeLikedSongs(local: LikedSongEntry[], remote: LikedSongEntry[]): LikedSongEntry[] {
  const map = new Map<string, LikedSongEntry>();
  for (const item of remote) {
    if (item?.id) map.set(item.id, { ...item });
  }
  for (const item of local) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    if (!prev || item.updatedAt >= prev.updatedAt) {
      map.set(item.id, { ...item });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_LIKED_ITEMS);
}

function mergeLikedAlbums(local: LikedAlbumEntry[], remote: LikedAlbumEntry[]): LikedAlbumEntry[] {
  const map = new Map<string, LikedAlbumEntry>();
  for (const item of remote) {
    if (item?.id) map.set(item.id, { ...item });
  }
  for (const item of local) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    if (!prev || item.updatedAt >= prev.updatedAt) {
      map.set(item.id, { ...item });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_LIKED_ITEMS);
}

function mergeSearchHistory(
  local: SearchHistoryEntry[],
  remote: SearchHistoryEntry[],
): SearchHistoryEntry[] {
  const map = new Map<string, SearchHistoryEntry>();
  for (const item of [...remote, ...local]) {
    const clean = item?.query?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    const prev = map.get(key);
    if (!prev || item.searchedAt > prev.searchedAt) {
      map.set(key, { query: clean, searchedAt: item.searchedAt });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.searchedAt - a.searchedAt)
    .slice(0, MAX_SEARCH_HISTORY);
}

export function mergeWithRemote(local: LocalUserState, remote: RemoteUserDoc): LocalUserState {
  const playedSongsHistory = mergePlayedSongs(
    local.playedSongsHistory,
    remote.playedSongsHistory,
    local.pendingPlayDeltas,
  );
  const playedAlbumsHistory = mergePlayedAlbums(
    local.playedAlbumsHistory,
    remote.playedAlbumsHistory,
    local.pendingAlbumDeltas,
  );
  const likedSongs = mergeLikedSongs(local.likedSongs, remote.likedSongs);
  const likedAlbums = mergeLikedAlbums(local.likedAlbums, remote.likedAlbums);
  const searchHistory = mergeSearchHistory(local.searchHistory, remote.searchHistory);

  const lastSongPlayed =
    local.lastSongPlayed && remote.lastSongPlayed
      ? local.lastSongPlayed.playedAt >= remote.lastSongPlayed.playedAt
        ? local.lastSongPlayed
        : remote.lastSongPlayed
      : local.lastSongPlayed ?? remote.lastSongPlayed;

  const baseTime = Math.max(remote.timeSpentSec, local.timeSpentSec - local.pendingTimeDeltaSec);
  const timeSpentSec = Math.max(local.timeSpentSec, baseTime + local.pendingTimeDeltaSec);

  return {
    ...local,
    profile: {
      email: local.profile.email ?? remote.email,
      name: local.profile.name ?? remote.name,
      photoURL: local.profile.photoURL ?? remote.photoURL,
      joinedAt: Math.min(local.profile.joinedAt, remote.joinedAt || local.profile.joinedAt),
      lastLoginAt: Math.max(local.profile.lastLoginAt, remote.lastLoginAt || 0),
    },
    lastSongPlayed,
    playedSongsHistory,
    playedAlbumsHistory,
    timeSpentSec,
    likedSongs,
    likedAlbums,
    searchHistory,
    lastSyncedAt: remote.lastSyncedAt ?? local.lastSyncedAt,
    forYouUnlocked: local.forYouUnlocked || playedSongsHistory.length >= FOR_YOU_UNLOCK_PLAYS,
  };
}

export function buildRemotePayload(state: LocalUserState, syncedAt: number): RemoteUserDoc {
  return {
    email: state.profile.email,
    name: state.profile.name,
    photoURL: state.profile.photoURL,
    joinedAt: state.profile.joinedAt,
    lastLoginAt: state.profile.lastLoginAt,
    lastSongPlayed: state.lastSongPlayed,
    playedSongsHistory: state.playedSongsHistory.slice(0, MAX_CLOUD_SONGS),
    playedAlbumsHistory: state.playedAlbumsHistory.slice(0, MAX_CLOUD_ALBUMS),
    timeSpentSec: Math.max(0, Math.floor(state.timeSpentSec)),
    likedSongs: state.likedSongs.slice(0, MAX_LIKED_ITEMS),
    likedAlbums: state.likedAlbums.slice(0, MAX_LIKED_ITEMS),
    searchHistory: state.searchHistory.slice(0, MAX_CLOUD_SEARCHES),
    lastSyncedAt: syncedAt,
  };
}
