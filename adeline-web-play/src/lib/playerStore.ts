import { useSyncExternalStore } from 'react';
import type { StoredSong } from '@shared/types';
import { queueTarget } from '@shared/utils';
import { loadPlaybackSnapshot, savePlaybackSnapshot } from './db';
import { fetchLyrics, fetchUpNextQueue, resolveVideoIdForSong, type LyricsData } from './musicApi';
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

function emit() {
  for (const listener of listeners) listener();
}

function getAudio(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.volume = state.volume;

  audio.addEventListener('timeupdate', () => {
    if (!audio) return;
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
    lastListenTick = Date.now();
    state = { ...state, isPlaying: true, isLoading: false, error: null };
    emit();
  });

  audio.addEventListener('pause', () => {
    state = { ...state, isPlaying: false };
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
    state = {
      ...state,
      isPlaying: false,
      isLoading: false,
      error: 'Unable to play this track in browser',
    };
    emit();
  });

  audio.addEventListener('ended', () => {
    void nextTrack();
  });

  return audio;
}

function persistSnapshot() {
  void savePlaybackSnapshot({
    queue: state.queue.slice(0, 50),
    index: state.index,
    positionSec: state.currentTime,
    shuffle: state.shuffle,
    repeatMode: state.repeatMode,
    volume: state.volume,
  });
}

function updateMediaSession(song: StoredSong) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: song.title,
    artist: song.artistName,
    artwork: song.artworkUrl ? [{ src: song.artworkUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
  });
  navigator.mediaSession.setActionHandler('play', () => void togglePlay());
  navigator.mediaSession.setActionHandler('pause', () => void togglePlay());
  navigator.mediaSession.setActionHandler('previoustrack', () => void previousTrack());
  navigator.mediaSession.setActionHandler('nexttrack', () => void nextTrack());
  navigator.mediaSession.setActionHandler('seekto', (details) => {
    if (typeof details.seekTime === 'number') seekTo(details.seekTime);
  });
}

export function subscribePlayer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePlayer(): PlayerState {
  return useSyncExternalStore(subscribePlayer, () => state, () => state);
}

export async function restorePlayback(): Promise<void> {
  const snap = await loadPlaybackSnapshot();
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
    currentTime: snap.positionSec || 0,
  };
  emit();
}

async function startPlayback(song: StoredSong, autoPlay = true) {
  const requestId = ++playRequestId;
  const player = getAudio();

  state = {
    ...state,
    currentSong: song,
    isLoading: true,
    error: null,
    currentTime: 0,
    duration: 0,
    lyrics: null,
    lyricsLoading: true,
  };
  emit();
  updateMediaSession(song);
  recordSongPlay(song);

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

  player.src = `/api/stream?videoId=${encodeURIComponent(videoId)}`;
  player.load();

  if (autoPlay) {
    try {
      await player.play();
    } catch {
      if (requestId === playRequestId) {
        state = { ...state, isLoading: false, isPlaying: false };
        emit();
      }
    }
  }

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
  if (!player.src) {
    await startPlayback(state.currentSong, true);
    return;
  }
  if (player.paused) {
    await player.play().catch(() => undefined);
  } else {
    player.pause();
  }
}

// Read the media clock between timeupdate events without re-rendering the player.
export function getPlaybackTime() {
  return audio?.currentTime ?? state.currentTime;
}

export function seekTo(seconds: number) {
  const player = getAudio();
  if (!Number.isFinite(seconds) || seconds < 0) return;
  player.currentTime = seconds;
  state = { ...state, currentTime: seconds };
  emit();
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
