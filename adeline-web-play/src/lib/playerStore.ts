import { useSyncExternalStore } from 'react';
import type { StoredSong } from '@shared/types';
import { queueTarget } from '@shared/utils';
import { streamUrl } from './apiUrl';
import { loadPlaybackSnapshot, savePlaybackSnapshot, type PlaybackSnapshot } from './db';
import { fetchLyrics, fetchUpNextQueue, resolveVideoIdForSong, type LyricsData } from './musicApi';
import { isOfflineAudio, readOfflineAudio } from './offlineAudio';
import { addListeningSeconds, recordSongPlay } from './userStore';

export type RepeatMode = 'off' | 'all' | 'one';

export type PlayerState = {
  queue: StoredSong[];
  index: number;
  currentSong: StoredSong | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  sheetOpen: boolean;
  activeDrawer: 'none' | 'queue' | 'lyrics';
};

let state: PlayerState = {
  queue: [],
  index: -1,
  currentSong: null,
  isPlaying: false,
  isLoading: false,
  error: null,
  currentTime: 0,
  duration: 0,
  volume: 0.9,
  shuffle: false,
  repeatMode: 'off',
  lyrics: null,
  lyricsLoading: false,
  sheetOpen: false,
  activeDrawer: 'none',
};

const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let playRequestId = 0;
let lastListenTick = 0;
let loadedSongId: string | undefined;
let offlineObjectUrl: string | undefined;
const PLAYBACK_CHECKPOINT = 'adeline_playback_checkpoint';
let restoreRequest: Promise<void> | undefined;

const PLAYBACK_OWNER = 'adeline_playback_owner';

function claimPlayback() {
  try {
    localStorage.setItem(PLAYBACK_OWNER, `${Date.now()}-${Math.random()}`);
  } catch {
  }
}

function handlePlaybackOwner(event: StorageEvent) {
  if (event.key !== PLAYBACK_OWNER || !event.newValue) return;
  if (localStorage.getItem(PLAYBACK_OWNER) === event.newValue) audio?.pause();
}

function checkpointWhenHidden() {
  if (document.visibilityState === 'hidden') persistSnapshot();
}

window.addEventListener('storage', handlePlaybackOwner);
window.addEventListener('pagehide', persistSnapshot);
document.addEventListener('visibilitychange', checkpointWhenHidden);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    persistSnapshot();
    playRequestId++;
    const player = audio;
    audio = null;
    loadedSongId = undefined;
    player?.pause();
    player?.removeAttribute('src');
    player?.load();
    if (offlineObjectUrl) URL.revokeObjectURL(offlineObjectUrl);
    window.removeEventListener('storage', handlePlaybackOwner);
    window.removeEventListener('pagehide', persistSnapshot);
    document.removeEventListener('visibilitychange', checkpointWhenHidden);
  });
}

function emit() {
  for (const listener of listeners) listener();
}

function getAudio(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.volume = state.volume;

  for (const event of ['playing', 'pause', 'durationchange', 'seeked', 'ratechange', 'ended', 'emptied', 'error']) {
    audio.addEventListener(event, syncMediaSession);
  }

  audio.addEventListener('timeupdate', () => {
    if (!audio || loadedSongId !== state.currentSong?.id) return;
    const now = Date.now();
    if (state.isPlaying && now - lastListenTick >= 5000) {
      lastListenTick = now;
      addListeningSeconds(5);
    }
    state = {
      ...state,
      currentTime: audio.currentTime || 0,
      duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration,
    };
    emit();
  });

  audio.addEventListener('loadedmetadata', () => {
    if (!audio) return;
    state = {
      ...state,
      duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration,
    };
    emit();
  });

  audio.addEventListener('playing', () => {
    if (!audio || loadedSongId !== state.currentSong?.id) return;
    lastListenTick = Date.now();
    state = { ...state, isPlaying: true, isLoading: false, error: null };
    emit();
  });

  audio.addEventListener('pause', () => {
    if (!audio || !audio.paused || loadedSongId !== state.currentSong?.id) return;
    state = { ...state, isPlaying: false, currentTime: audio?.currentTime ?? state.currentTime };
    emit();
    persistSnapshot();
  });

  audio.addEventListener('waiting', () => {
    state = { ...state, isLoading: true };
    emit();
  });

  audio.addEventListener('canplay', () => {
    state = { ...state, isLoading: false };
    emit();
  });

  audio.addEventListener('error', () => {
    if (!audio?.error || loadedSongId !== state.currentSong?.id) return;
    state = {
      ...state,
      isPlaying: false,
      isLoading: false,
      error: state.currentSong && isOfflineAudio(state.currentSong)
        ? 'This audio file couldn’t play.'
        : 'This track is unavailable right now. Press Play to retry.',
    };
    emit();
  });

  audio.addEventListener('ended', () => {
    if (audio?.ended && loadedSongId === state.currentSong?.id) void nextTrack();
  });

  return audio;
}

function persistSnapshot() {
  if (!state.currentSong || state.index < 0) return;
  const queueStart = Math.max(0, state.index - 25);
  const snapshot: PlaybackSnapshot = {
    queue: state.queue.slice(queueStart, queueStart + 50),
    index: state.index - queueStart,
    positionSec: getPlaybackTime(),
    durationSec: state.duration,
    shuffle: state.shuffle,
    repeatMode: state.repeatMode,
    volume: state.volume,
  };
  try {
    localStorage.setItem(PLAYBACK_CHECKPOINT, JSON.stringify(snapshot));
  } catch {
  }
  void savePlaybackSnapshot(snapshot).catch(() => undefined);
}

function syncMediaSession() {
  if (!audio || !('mediaSession' in navigator)) return;
  const session = navigator.mediaSession;
  const { duration, currentTime, playbackRate, paused, ended, error } = audio;
  session.playbackState = error || ended ? 'none' : paused ? 'paused' : 'playing';
  if (!session.setPositionState) return;
  if (error || !Number.isFinite(duration) || duration <= 0 || !playbackRate) {
    session.setPositionState();
    return;
  }
  session.setPositionState({
    duration,
    playbackRate,
    position: Math.max(0, Math.min(currentTime, duration)),
  });
}

function updateMediaSession(song: StoredSong) {
  if (!('mediaSession' in navigator)) return;
  const session = navigator.mediaSession;
  session.metadata = new MediaMetadata({
    title: song.title,
    artist: song.artistName,
    artwork: [{ src: song.artworkUrl || '/icon.png' }],
  });
  const seek = (seconds: number) => {
    if (state.duration > 0) seekTo(Math.max(0, Math.min(seconds, state.duration)));
  };
  const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', () => { if (!audio || audio.paused) void togglePlay(); }],
    ['pause', () => audio?.pause()],
    ['previoustrack', () => void previousTrack()],
    ['nexttrack', () => void nextTrack()],
    ['seekto', ({ seekTime }) => { if (seekTime != null) seek(seekTime); }],
    ['seekbackward', ({ seekOffset }) => seek(getPlaybackTime() - (seekOffset ?? 10))],
    ['seekforward', ({ seekOffset }) => seek(getPlaybackTime() + (seekOffset ?? 10))],
  ];
  for (const [action, handler] of actions) {
    try {
      session.setActionHandler(action, handler);
    } catch {
    }
  }
}

export function subscribePlayer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePlayer(): PlayerState {
  return useSyncExternalStore(subscribePlayer, () => state, () => state);
}

export function restorePlayback(): Promise<void> {
  restoreRequest ??= restoreSnapshot();
  return restoreRequest;
}

async function restoreSnapshot() {
  let snap: PlaybackSnapshot | null = null;
  try {
    snap = JSON.parse(localStorage.getItem(PLAYBACK_CHECKPOINT) ?? 'null');
  } catch {
  }
  if (!snap?.queue?.[snap.index]) snap = await loadPlaybackSnapshot().catch(() => null);
  if (state.currentSong || playRequestId > 0) return;
  if (!snap || snap.queue.length === 0 || snap.index < 0 || snap.index >= snap.queue.length) return;
  const song = snap.queue[snap.index];
  state = {
    ...state,
    queue: snap.queue,
    index: snap.index,
    currentSong: song,
    shuffle: snap.shuffle,
    repeatMode: snap.repeatMode,
    volume: snap.volume ?? 0.9,
    currentTime: Math.max(0, snap.positionSec || 0),
    duration: Math.max(0, snap.durationSec || 0),
  };
  emit();
}

async function startPlayback(song: StoredSong, autoPlay = true, resumeAt?: number) {
  const requestId = ++playRequestId;
  const player = getAudio();
  loadedSongId = undefined;
  player.pause();

  state = {
    ...state,
    currentSong: song,
    isPlaying: false,
    isLoading: true,
    error: null,
    currentTime: resumeAt ?? 0,
    duration: resumeAt == null ? 0 : state.duration,
    lyrics: null,
    lyricsLoading: !isOfflineAudio(song),
  };
  emit();

  if (isOfflineAudio(song)) {
    const blob = await readOfflineAudio(song).catch(() => null);
    if (requestId !== playRequestId) return;
    if (!blob) {
      state = { ...state, isLoading: false, error: 'This file is no longer available offline.' };
      emit();
      return;
    }
    const url = URL.createObjectURL(blob);
    if (offlineObjectUrl) URL.revokeObjectURL(offlineObjectUrl);
    offlineObjectUrl = url;
    loadedSongId = song.id;
    player.src = url;
    player.load();
    if (resumeAt && resumeAt > 0) player.currentTime = resumeAt;
    updateMediaSession(song);
    if (autoPlay) {
      claimPlayback();
      await player.play().catch(() => {
        if (requestId !== playRequestId) return;
        state = { ...state, isLoading: false, error: 'This audio format could not play.' };
        emit();
      });
    }
    if (requestId === playRequestId) persistSnapshot();
    return;
  }

  if (resumeAt == null) recordSongPlay(song);

  const videoId = song.videoId ?? (await resolveVideoIdForSong(song));
  if (requestId !== playRequestId) return;

  if (!videoId) {
    state = { ...state, isLoading: false, isPlaying: false, lyricsLoading: false, error: 'Track stream not found' };
    emit();
    return;
  }

  const enrichedSong: StoredSong = { ...song, videoId };
  const updatedQueue = state.queue.map((item, idx) => (idx === state.index ? enrichedSong : item));
  state = { ...state, currentSong: enrichedSong, queue: updatedQueue };
  emit();

  if (offlineObjectUrl) {
    URL.revokeObjectURL(offlineObjectUrl);
    offlineObjectUrl = undefined;
  }
  loadedSongId = enrichedSong.id;
  player.src = streamUrl(`/api/stream?videoId=${encodeURIComponent(videoId)}`);
  player.load();
  if (resumeAt && resumeAt > 0) player.currentTime = resumeAt;
  updateMediaSession(enrichedSong);

  if (autoPlay) {
    try {
      claimPlayback();
      await player.play();
    } catch (error) {
      if (requestId === playRequestId && !(error instanceof DOMException && error.name === 'AbortError')) {
        state = { ...state, isLoading: false, isPlaying: false,
          error: state.error ?? 'Playback couldn’t start. Press Play to retry.' };
        emit();
      }
    }
  }

  if (requestId !== playRequestId) return;
  persistSnapshot();

  const { queue: upNext, lyricsBrowseId } = await fetchUpNextQueue(videoId);
  if (requestId !== playRequestId) return;

  if (upNext.length > 0 && state.queue.length <= 2) {
    const existingIds = new Set(state.queue.map((s) => s.videoId ?? s.id));
    const additions = upNext.filter((s) => !existingIds.has(s.videoId ?? s.id));
    if (additions.length > 0) {
      state = { ...state, queue: [...state.queue, ...additions] };
      emit();
      persistSnapshot();
    }
  }

  const lyrics = await fetchLyrics(enrichedSong.title, enrichedSong.artistName, state.duration || undefined, lyricsBrowseId);
  if (requestId === playRequestId) {
    state = { ...state, lyrics, lyricsLoading: false };
    emit();
  }
}

export async function playSong(song: StoredSong, queue?: StoredSong[]) {
  const nextQueue = queue && queue.length > 0 ? queue : [song];
  const idx = Math.max(
    0,
    nextQueue.findIndex((s) => s.id === song.id || (song.videoId && s.videoId === song.videoId)),
  );
  state = {
    ...state,
    queue: nextQueue,
    index: idx,
  };
  await startPlayback(nextQueue[idx] ?? song, true);
}

export async function togglePlay() {
  const player = getAudio();
  if (!state.currentSong) return;
  if (!player.src || player.error || loadedSongId !== state.currentSong.id) {
    await startPlayback(state.currentSong, true, state.currentTime);
    return;
  }
  if (player.paused) {
    claimPlayback();
    const requestId = playRequestId;
    await player.play().catch(error => {
      if (requestId !== playRequestId || error?.name === 'AbortError') return;
      state = { ...state, isLoading: false, isPlaying: false,
        error: state.error ?? 'Playback couldn’t start. Press Play to retry.' };
      emit();
    });
  } else {
    player.pause();
  }
}

export function getPlaybackTime() {
  return audio?.readyState && loadedSongId === state.currentSong?.id
    ? audio.currentTime
    : state.currentTime;
}

export function seekTo(seconds: number) {
  const player = getAudio();
  if (!Number.isFinite(seconds) || seconds < 0) return;
  player.currentTime = seconds;
  state = { ...state, currentTime: seconds };
  emit();
  persistSnapshot();
}

export function setVolume(vol: number) {
  const clamped = Math.max(0, Math.min(1, vol));
  const player = getAudio();
  player.volume = clamped;
  state = { ...state, volume: clamped };
  emit();
  persistSnapshot();
}

export async function nextTrack() {
  if (state.queue.length === 0) return;
  const targetIdx = queueTarget(state.index, 1, state.queue.length, state.shuffle, state.repeatMode);
  if (targetIdx < 0 || targetIdx >= state.queue.length) {
    state = { ...state, isPlaying: false };
    emit();
    return;
  }
  state = { ...state, index: targetIdx };
  await startPlayback(state.queue[targetIdx], true);
}

export async function previousTrack() {
  const player = getAudio();
  if (player.currentTime > 3) {
    seekTo(0);
    return;
  }
  if (state.queue.length === 0) return;
  const targetIdx = queueTarget(state.index, -1, state.queue.length, false, state.repeatMode);
  if (targetIdx < 0 || targetIdx >= state.queue.length) return;
  state = { ...state, index: targetIdx };
  await startPlayback(state.queue[targetIdx], true);
}

export function toggleShuffle() {
  state = { ...state, shuffle: !state.shuffle };
  emit();
  persistSnapshot();
}

export function cycleRepeat() {
  const order: RepeatMode[] = ['off', 'all', 'one'];
  const next = order[(order.indexOf(state.repeatMode) + 1) % order.length];
  state = { ...state, repeatMode: next };
  emit();
  persistSnapshot();
}

export function addToQueue(song: StoredSong) {
  if (state.queue.length === 0) {
    void playSong(song);
    return;
  }
  state = { ...state, queue: [...state.queue, song] };
  emit();
  persistSnapshot();
}

export function playNextInQueue(song: StoredSong) {
  if (state.queue.length === 0) {
    void playSong(song);
    return;
  }
  const nextQueue = [...state.queue];
  nextQueue.splice(state.index + 1, 0, song);
  state = { ...state, queue: nextQueue };
  emit();
  persistSnapshot();
}

export function removeFromQueue(idx: number) {
  if (idx < 0 || idx >= state.queue.length || idx === state.index) return;
  const nextQueue = state.queue.filter((_, i) => i !== idx);
  const nextIndex = idx < state.index ? state.index - 1 : state.index;
  state = { ...state, queue: nextQueue, index: nextIndex };
  emit();
  persistSnapshot();
}

export function setSheetOpen(open: boolean, drawer: PlayerState['activeDrawer'] = 'none') {
  state = { ...state, sheetOpen: open, activeDrawer: open ? drawer : state.activeDrawer };
  emit();
}

export function setActiveDrawer(drawer: 'none' | 'queue' | 'lyrics') {
  state = { ...state, activeDrawer: state.activeDrawer === drawer ? 'none' : drawer };
  emit();
}
