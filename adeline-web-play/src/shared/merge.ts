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
  type PlayedAlbumEntry,
  type PlayedSongEntry,
  type RemoteUserDoc,
  type SearchHistoryEntry,
  type SharedUserState,
} from './types';

function finiteNonNeg(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function mergePlayedSongs(
  local: PlayedSongEntry[],
  remote: PlayedSongEntry[],
  pendingDeltas: Record<string, number>,
): PlayedSongEntry[] {
  const map = new Map<string, PlayedSongEntry>();

  for (const item of remote) {
    if (!item?.id) continue;
    map.set(item.id, {
      ...item,
      playCount: Math.max(1, Math.floor(finiteNonNeg(item.playCount, 1))),
      lastPlayedAt: finiteNonNeg(item.lastPlayedAt, 0),
    });
  }

  for (const item of local) {
    if (!item?.id) continue;
    const localCount = Math.max(1, Math.floor(finiteNonNeg(item.playCount, 1)));
    const localTime = finiteNonNeg(item.lastPlayedAt, 0);
    const prev = map.get(item.id);
    const delta = Math.max(0, Math.floor(finiteNonNeg(pendingDeltas[item.id], 0)));
    if (!prev) {
      map.set(item.id, { ...item, playCount: localCount, lastPlayedAt: localTime });
      continue;
    }
    const baseCount = Math.max(prev.playCount, localCount - delta);
    map.set(item.id, {
      ...(localTime >= prev.lastPlayedAt ? item : prev),
      playCount: Math.max(localCount, baseCount + delta),
      lastPlayedAt: Math.max(prev.lastPlayedAt, localTime),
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
    map.set(item.id, {
      ...item,
      playCount: Math.max(1, Math.floor(finiteNonNeg(item.playCount, 1))),
      lastPlayedAt: finiteNonNeg(item.lastPlayedAt, 0),
    });
  }

  for (const item of local) {
    if (!item?.id) continue;
    const localCount = Math.max(1, Math.floor(finiteNonNeg(item.playCount, 1)));
    const localTime = finiteNonNeg(item.lastPlayedAt, 0);
    const prev = map.get(item.id);
    const delta = Math.max(0, Math.floor(finiteNonNeg(pendingDeltas[item.id], 0)));
    if (!prev) {
      map.set(item.id, { ...item, playCount: localCount, lastPlayedAt: localTime });
      continue;
    }
    const baseCount = Math.max(prev.playCount, localCount - delta);
    map.set(item.id, {
      ...(localTime >= prev.lastPlayedAt ? item : prev),
      playCount: Math.max(localCount, baseCount + delta),
      lastPlayedAt: Math.max(prev.lastPlayedAt, localTime),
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

export function mergeWithRemote<T extends SharedUserState>(local: T, remote: RemoteUserDoc): T {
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

  const baseTime = Math.max(
    finiteNonNeg(remote.timeSpentSec, 0),
    finiteNonNeg(local.timeSpentSec, 0) - finiteNonNeg(local.pendingTimeDeltaSec, 0),
  );
  const timeSpentSec = Math.max(
    finiteNonNeg(local.timeSpentSec, 0),
    baseTime + finiteNonNeg(local.pendingTimeDeltaSec, 0),
  );

  return {
    ...local,
    profile: {
      email: local.profile.email ?? remote.email,
      name: local.profile.name ?? remote.name,
      photoURL: local.profile.photoURL ?? remote.photoURL,
      joinedAt: Math.min(
        finiteNonNeg(local.profile.joinedAt, Date.now()),
        finiteNonNeg(remote.joinedAt, Date.now()) || Date.now(),
      ),
      lastLoginAt: Math.max(finiteNonNeg(local.profile.lastLoginAt, 0), finiteNonNeg(remote.lastLoginAt, 0)),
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

export function buildRemotePayload(state: SharedUserState, syncedAt: number): RemoteUserDoc {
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
