export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'pending' | 'failed';

export type StoredSong = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  artworkUrl: string;
};

export type StoredAlbum = {
  id: string;
  title: string;
  artistName: string;
  artworkUrl: string;
  kindLabel?: 'Album' | 'Single' | 'EP';
  externalUrl?: string;
  browseId?: string;
  year?: string;
};

export type PlayedSongEntry = StoredSong & {
  playCount: number;
  lastPlayedAt: number;
  albumId?: string;
  albumTitle?: string;
};

export type PlayedAlbumEntry = StoredAlbum & {
  playCount: number;
  lastPlayedAt: number;
};

export type LikedSongEntry = StoredSong & {
  liked: boolean;
  updatedAt: number;
};

export type LikedAlbumEntry = StoredAlbum & {
  liked: boolean;
  updatedAt: number;
};

export type SearchHistoryEntry = {
  query: string;
  searchedAt: number;
};

export type SyncHistoryEntry = {
  id: string;
  at: number;
  status: 'synced' | 'pending' | 'failed';
  summary: string;
};

export type SyncedUserProfile = {
  email: string | null;
  name: string | null;
  photoURL: string | null;
  joinedAt: number;
  lastLoginAt: number;
};

export type DownloadedSongEntry = StoredSong & {
  localUri: string;
  sizeBytes: number;
  downloadedAt: number;
  mimeType: string;
};

export type CachedSongEntry = StoredSong & {
  localUri: string;
  sizeBytes: number;
  cachedAt: number;
  lastPlayedAt: number;
  mimeType: string;
};

export type RemoteUserDoc = {
  email: string | null;
  name: string | null;
  photoURL: string | null;
  joinedAt: number;
  lastLoginAt: number;
  lastSongPlayed: (StoredSong & { playedAt: number }) | null;
  playedSongsHistory: PlayedSongEntry[];
  playedAlbumsHistory: PlayedAlbumEntry[];
  timeSpentSec: number;
  likedSongs: LikedSongEntry[];
  likedAlbums: LikedAlbumEntry[];
  searchHistory: SearchHistoryEntry[];
  lastSyncedAt: number | null;
};

export type LocalUserState = {
  ownerKey: string;
  profile: SyncedUserProfile;
  lastSongPlayed: (StoredSong & { playedAt: number }) | null;
  playedSongsHistory: PlayedSongEntry[];
  playedAlbumsHistory: PlayedAlbumEntry[];
  timeSpentSec: number;
  pendingTimeDeltaSec: number;
  pendingPlayDeltas: Record<string, number>;
  pendingAlbumDeltas: Record<string, number>;
  likedSongs: LikedSongEntry[];
  likedAlbums: LikedAlbumEntry[];
  searchHistory: SearchHistoryEntry[];
  downloads: DownloadedSongEntry[];
  cachedSongs: CachedSongEntry[];
  syncPending: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  lastError: string | null;
  syncHistory: SyncHistoryEntry[];
  forYouUnlocked: boolean;
  hydrated?: boolean;
  dirtyCounts: {
    plays: number;
    albums: number;
    likes: number;
    searches: number;
  };
};

export const AUTO_SYNC_INTERVAL_MS = 2.5 * 60 * 60 * 1000;
export const FOR_YOU_UNLOCK_PLAYS = 2;
export const MAX_SONG_HISTORY = 200;
export const MAX_ALBUM_HISTORY = 100;
export const MAX_SEARCH_HISTORY = 40;
export const MAX_SYNC_HISTORY = 2;
export const MAX_LIKED_ITEMS = 300;
export const MAX_CLOUD_SONGS = 120;
export const MAX_CLOUD_ALBUMS = 60;
export const MAX_CLOUD_SEARCHES = 30;
