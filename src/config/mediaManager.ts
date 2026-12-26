import { useSyncExternalStore } from 'react';
import {
  cancelAudioDownload,
  clearAudioCacheBucket,
  completeStreamCache,
  deleteLocalAudioFile,
  downloadAudioToFile,
  localAudioFileExists,
  showSystemNotification,
  subscribeDownloadProgress,
} from '../../modules/stream-proxy';
import { showTopToast } from '../ui/TopToast';
import { resolveAudioStream } from '../youtube/streamResolver';
import { searchYouTubeMusicSongs } from '../youtube/queue';
import {
  clearAllCachedSongs,
  getCachedSong,
  getDownloadedSong,
  removeCachedSong,
  removeDownloadedSong,
  upsertCachedSong,
  upsertDownloadedSong,
} from './syncEngine';
import type { StoredSong } from './types';

export type ActiveDownload = {
  song: StoredSong;
  bytesWritten: number;
  totalBytes: number;
  progress: number;
  status: 'downloading' | 'failed';
};

type DownloadListener = () => void;

const listeners = new Set<DownloadListener>();
let activeDownloads: Record<string, ActiveDownload> = {};
const cachingInFlight = new Set<string>();
let currentCacheSongId: string | null = null;
let progressSub: { remove(): void } | null = null;

function emit() {
  for (const l of listeners) l();
}

function ensureProgressListener() {
  if (progressSub) return;
  progressSub = subscribeDownloadProgress(event => {
    const current = activeDownloads[event.id];
    if (!current) return;
    const safeWritten = Number.isFinite(event.bytesWritten) && event.bytesWritten >= 0 ? event.bytesWritten : 0;
    const safeTotal = Number.isFinite(event.totalBytes) && event.totalBytes > 0 ? event.totalBytes : 0;
    const progress = safeTotal > 0 ? Math.min(1, safeWritten / safeTotal) : 0;
    activeDownloads = {
      ...activeDownloads,
      [event.id]: {
        ...current,
        bytesWritten: safeWritten,
        totalBytes: safeTotal,
        progress,
        status: 'downloading',
      },
    };
    emit();
  });
}

export function getBestPlayableLocalUri(songId: string): string | null {
  const downloaded = getDownloadedSong(songId);
  if (downloaded && localAudioFileExists(downloaded.localUri)) {
    return downloaded.localUri;
  }
  const cached = getCachedSong(songId);
  if (cached && localAudioFileExists(cached.localUri)) {
    return cached.localUri;
  }
  return null;
}

function subscribeActiveDownloads(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getActiveDownloadsSnapshot(): Record<string, ActiveDownload> {
  return activeDownloads;
}

export function useActiveDownloads(): Record<string, ActiveDownload> {
  return useSyncExternalStore(
    subscribeActiveDownloads,
    getActiveDownloadsSnapshot,
    getActiveDownloadsSnapshot,
  );
}

export async function startSongDownload(song: StoredSong): Promise<boolean> {
  if (activeDownloads[song.id]?.status === 'downloading') return true;
  const existingDownload = getDownloadedSong(song.id);
  if (existingDownload && localAudioFileExists(existingDownload.localUri)) {
    return true;
  }

  ensureProgressListener();
  activeDownloads = {
    ...activeDownloads,
    [song.id]: {
      song,
      bytesWritten: 0,
      totalBytes: 0,
      progress: 0,
      status: 'downloading',
    },
  };
  emit();

  try {
    let videoId = song.videoId;
    if (!videoId) {
      const results = await searchYouTubeMusicSongs(`${song.title} ${song.artistName}`);
      videoId = results[0]?.videoId;
    }
    if (!videoId) throw new Error('Track not found');
    const resolved = await resolveAudioStream(videoId);
    if (!resolved) throw new Error('Stream unavailable');

    if (activeDownloads[song.id]) {
      activeDownloads = {
        ...activeDownloads,
        [song.id]: {
          ...activeDownloads[song.id],
          totalBytes: resolved.contentLength,
        },
      };
      emit();
    }

    const result = await downloadAudioToFile(
      song.id,
      resolved.url,
      resolved.userAgent,
      'downloads',
      resolved.mimeType,
    );

    if (!result) {
      const next = { ...activeDownloads };
      delete next[song.id];
      activeDownloads = next;
      emit();
      return false;
    }

    upsertDownloadedSong({
      ...song,
      videoId,
      localUri: result.localUri,
      sizeBytes: result.sizeBytes,
      downloadedAt: Date.now(),
      mimeType: result.mimeType,
    });

    const next = { ...activeDownloads };
    delete next[song.id];
    activeDownloads = next;
    emit();
    showTopToast(`Downloaded ${song.title}`);
    showSystemNotification('Download complete', `${song.title} · ${song.artistName}`);
    return true;
  } catch {
    if (activeDownloads[song.id]) {
      activeDownloads = {
        ...activeDownloads,
        [song.id]: {
          ...activeDownloads[song.id],
          status: 'failed',
        },
      };
      emit();
    }
    showTopToast(`Download failed: ${song.title}`);
    return false;
  }
}

export function cancelSongDownload(songId: string) {
  cancelAudioDownload(songId);
  const next = { ...activeDownloads };
  delete next[songId];
  activeDownloads = next;
  emit();
}

export function deleteSongDownload(songId: string) {
  const existing = getDownloadedSong(songId);
  if (existing) deleteLocalAudioFile(existing.localUri);
  removeDownloadedSong(songId);
}

export function cancelBackgroundCache(exceptSongId?: string) {
  if (currentCacheSongId && currentCacheSongId !== exceptSongId) {
    cancelAudioDownload(currentCacheSongId);
    cachingInFlight.delete(currentCacheSongId);
    currentCacheSongId = null;
  }
}

export function cacheSongInBackground(
  song: StoredSong,
  streamUrl: string,
  userAgent: string,
  mimeType: string,
) {
  if (cachingInFlight.has(song.id)) return;
  const existing = getCachedSong(song.id);
  if (existing && localAudioFileExists(existing.localUri)) {
    upsertCachedSong({ ...existing, ...song, lastPlayedAt: Date.now() });
    return;
  }
  cancelBackgroundCache(song.id);
  currentCacheSongId = song.id;
  cachingInFlight.add(song.id);
  void completeStreamCache(song.id)
    .then(teed => teed ?? downloadAudioToFile(song.id, streamUrl, userAgent, 'cache', mimeType))
    .then(result => {
      if (!result) return;
      upsertCachedSong({
        ...song,
        localUri: result.localUri,
        sizeBytes: result.sizeBytes,
        cachedAt: Date.now(),
        lastPlayedAt: Date.now(),
        mimeType: result.mimeType,
      });
    })
    .finally(() => {
      cachingInFlight.delete(song.id);
      if (currentCacheSongId === song.id) currentCacheSongId = null;
    });
}

export function deleteSingleCachedSong(songId: string) {
  const existing = getCachedSong(songId);
  if (existing) deleteLocalAudioFile(existing.localUri);
  removeCachedSong(songId);
}

export function clearAudioCache() {
  clearAudioCacheBucket();
  clearAllCachedSongs();
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
