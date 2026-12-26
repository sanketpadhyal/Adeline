import { useSyncExternalStore } from 'react';
import {
  cancelAudioDownload,
  clearAudioCacheBucket,
  completeStreamCache,
  deleteLocalAudioFile,
  downloadAudioToFile,
  downloadAudioToFileWithStatus,
  localAudioFileExists,
  showSystemNotification,
  subscribeDownloadProgress,
} from '../../modules/stream-proxy';
import { showTopToast } from '../ui/TopToast';
import { reportPlaybackFailure, resolveAudioStream } from '../youtube/streamResolver';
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
const cacheRuns = new Map<string, number>();
const downloadRuns = new Map<string, number>();
let currentCacheSongId: string | null = null;
let progressSub: { remove(): void } | null = null;
let nextRunId = 0;

function wait(milliseconds: number) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function emit() {
  for (const l of listeners) l();
}

const DOWNLOAD_PREFIX = 'download:';

function ensureProgressListener() {
  if (progressSub) return;
  progressSub = subscribeDownloadProgress(event => {
    if (!event.id.startsWith(DOWNLOAD_PREFIX)) return;
    const songId = event.id.slice(DOWNLOAD_PREFIX.length);
    const current = activeDownloads[songId];
    if (!current) return;
    const safeWritten = Number.isFinite(event.bytesWritten) && event.bytesWritten >= 0 ? event.bytesWritten : 0;
    const safeTotal = Number.isFinite(event.totalBytes) && event.totalBytes > 0 ? event.totalBytes : 0;
    const progress = safeTotal > 0 ? Math.min(1, safeWritten / safeTotal) : 0;
    activeDownloads = {
      ...activeDownloads,
      [songId]: {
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

function hasActiveManualDownload(): boolean {
  for (const key in activeDownloads) {
    if (activeDownloads[key]?.status === 'downloading') return true;
  }
  return false;
}

export function isSongDownloading(songId: string): boolean {
  return activeDownloads[songId]?.status === 'downloading';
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

export function useHasActiveDownloads(): boolean {
  return useSyncExternalStore(
    subscribeActiveDownloads,
    hasActiveManualDownload,
    hasActiveManualDownload,
  );
}

export async function startSongDownload(song: StoredSong): Promise<boolean> {
  if (activeDownloads[song.id]?.status === 'downloading') {
    showTopToast(`${song.title} is already downloading`);
    return true;
  }
  const existingDownload = getDownloadedSong(song.id);
  if (existingDownload && localAudioFileExists(existingDownload.localUri)) {
    return true;
  }
  const runId = ++nextRunId;
  downloadRuns.set(song.id, runId);
  const isCurrentRun = () => downloadRuns.get(song.id) === runId;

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
  showTopToast(`Download started: ${song.title}`);

  try {
    let videoId = song.videoId;
    if (!videoId) {
      const results = await searchYouTubeMusicSongs(`${song.title} ${song.artistName}`);
      videoId = results[0]?.videoId;
    }
    if (!videoId) throw new Error('Track not found');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (!isCurrentRun()) return false;
      const resolved = await resolveAudioStream(videoId);
      if (!isCurrentRun()) return false;
      if (resolved && activeDownloads[song.id]) {
        activeDownloads = {
          ...activeDownloads,
          [song.id]: {
            ...activeDownloads[song.id],
            totalBytes: resolved.contentLength,
            bytesWritten: 0,
            progress: 0,
          },
        };
        emit();
      }
      const outcome = resolved
        ? await downloadAudioToFileWithStatus(DOWNLOAD_PREFIX + song.id, resolved.url, resolved.userAgent, 'downloads', resolved.mimeType)
        : { file: null };
      if (!isCurrentRun()) return false;
      if (resolved && outcome.file) {
        upsertDownloadedSong({
          ...song,
          videoId,
          localUri: outcome.file.localUri,
          sizeBytes: outcome.file.sizeBytes,
          downloadedAt: Date.now(),
          mimeType: outcome.file.mimeType,
        });
        const next = { ...activeDownloads };
        delete next[song.id];
        activeDownloads = next;
        emit();
        showTopToast(`Downloaded ${song.title}`);
        showSystemNotification('Download complete', `${song.title} · ${song.artistName}`);
        return true;
      }
      if (resolved && outcome.errorStatus && outcome.errorStatus >= 400 && outcome.errorStatus <= 599) {
        reportPlaybackFailure(videoId, resolved.clientId);
      }
      if (attempt < 2) await wait(400 * (attempt + 1));
    }
    throw new Error('Download attempts exhausted');
  } catch {
    if (isCurrentRun() && activeDownloads[song.id]) {
      activeDownloads = {
        ...activeDownloads,
        [song.id]: {
          ...activeDownloads[song.id],
          status: 'failed',
        },
      };
      emit();
      showTopToast(`Download failed: ${song.title}`);
    }
    return false;
  } finally {
    if (downloadRuns.get(song.id) === runId) downloadRuns.delete(song.id);
  }
}

export function cancelSongDownload(songId: string) {
  downloadRuns.delete(songId);
  cancelAudioDownload(DOWNLOAD_PREFIX + songId);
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
    cancelAudioDownload(`cache:${currentCacheSongId}`);
    cacheRuns.delete(currentCacheSongId);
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
  if (cachingInFlight.has(song.id) || hasActiveManualDownload()) return;
  const existing = getCachedSong(song.id);
  if (existing && localAudioFileExists(existing.localUri)) {
    upsertCachedSong({ ...existing, ...song, lastPlayedAt: Date.now() });
    return;
  }
  cancelBackgroundCache(song.id);
  currentCacheSongId = song.id;
  cachingInFlight.add(song.id);
  const runId = ++nextRunId;
  cacheRuns.set(song.id, runId);
  const isCurrentRun = () => cacheRuns.get(song.id) === runId;
  void completeStreamCache(song.id)
    .then(teed => {
      if (!isCurrentRun() || teed) return teed;
      return downloadAudioToFile(`cache:${song.id}`, streamUrl, userAgent, 'cache', mimeType);
    })
    .then(result => {
      if (!result) return;
      if (!isCurrentRun()) {
        if (!cacheRuns.has(song.id) && getCachedSong(song.id)?.localUri !== result.localUri) {
          deleteLocalAudioFile(result.localUri);
        }
        return;
      }
      const evicted = upsertCachedSong({
        ...song,
        localUri: result.localUri,
        sizeBytes: result.sizeBytes,
        cachedAt: Date.now(),
        lastPlayedAt: Date.now(),
        mimeType: result.mimeType,
      });
      for (const item of evicted) deleteLocalAudioFile(item.localUri);
    })
    .catch(() => undefined)
    .finally(() => {
      if (cacheRuns.get(song.id) !== runId) return;
      cacheRuns.delete(song.id);
      cachingInFlight.delete(song.id);
      if (currentCacheSongId === song.id) currentCacheSongId = null;
    });
}

export function deleteSingleCachedSong(songId: string) {
  if (currentCacheSongId === songId) cancelBackgroundCache();
  const existing = getCachedSong(songId);
  if (existing) deleteLocalAudioFile(existing.localUri);
  removeCachedSong(songId);
}

export function clearAudioCache() {
  cancelBackgroundCache();
  clearAudioCacheBucket();
  clearAllCachedSongs();
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
