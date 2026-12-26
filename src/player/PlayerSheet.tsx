import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, memo, useCallback, useEffect, useRef, useState } from 'react';
import { showTopToast } from '../ui/TopToast';
import {
  Animated,
  AppState,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ArtworkPalette, getArtworkPalette, M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import {
  cacheSongInBackground,
  cancelBackgroundCache,
  deleteSongDownload,
  getBestPlayableLocalUri,
  recordSongPlay,
  setMusicPlayingForTimer,
  startSongDownload,
  toggleLikedSong,
  useActiveDownloads,
  useUserData,
} from '../config';
import CircularProgressRing from '../ui/CircularProgressRing';
import { useAppBackHandler } from '../navigation/backHandler';
import { getProxiedStreamUrl } from '../../modules/stream-proxy';
import { fetchSongLyrics, fetchSyncedLyricsLrc, type LyricsData } from '../youtube/playerExtras';
import { fetchUpNextQueue, searchYouTubeMusicSongs } from '../youtube/queue';
import { FullLyricsModal, MoreOptionsModal, QueueModal, SleepTimerModal } from './PlayerModals';
import {
  getCachedStream,
  invalidateStream,
  prefetchAudioStreams,
  reportPlaybackFailure,
  resolveAudioStream,
} from '../youtube/streamResolver';
import WavyProgressBar from './WavyProgressBar';
import { loadPlaybackState, savePlaybackState } from './playbackPersistence';

export type TrackItem = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  artworkUrl: string;
};

const M3_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const MINI_HEIGHT = 72;

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function toHdArtworkUrl(url: string): string {
  if (!url) return url;
  return url
    .replace(/=w\d+-h\d+[^&]*/, '=w720-h720-l90-rj')
    .replace('120x120bb', '600x600bb')
    .replace('240x240bb', '600x600bb');
}

function shuffleTrackItems(items: TrackItem[]): TrackItem[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}

function appendRandomTracks(queue: TrackItem[], incoming: TrackItem[]): TrackItem[] {
  const knownIds = new Set(queue.flatMap(item => [item.id, item.videoId].filter((id): id is string => Boolean(id))));
  const unique = incoming.filter(item => {
    const keys = [item.id, item.videoId].filter((id): id is string => Boolean(id));
    if (keys.some(key => knownIds.has(key))) return false;
    keys.forEach(key => knownIds.add(key));
    return true;
  });
  return [...queue, ...shuffleTrackItems(unique)];
}

function PlayerSheet({
  track,
  queueOverride,
  queueOfflineOnly = false,
  bottomInsetOffset,
  onBeforePlay,
  onChangeTrack,
  onOpenAlbum,
  onPlayingChange,
  onBufferingChange,
}: {
  track: TrackItem;
  queueOverride?: TrackItem[] | null;
  queueOfflineOnly?: boolean;
  bottomInsetOffset: number;
  onBeforePlay?: () => Promise<boolean>;
  onChangeTrack: (next: TrackItem) => void;
  onOpenAlbum?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  onBufferingChange?: (busy: boolean) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const expand = useRef(new Animated.Value(0)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;
  const likeScale = useRef(new Animated.Value(1)).current;
  const likeAnim = useRef(new Animated.Value(0)).current;
  const downloadAnim = useRef(new Animated.Value(0)).current;
  const lyricsBtnAnim = useRef(new Animated.Value(0)).current;
  const lyricsModeAnim = useRef(new Animated.Value(0)).current;
  const prevPressAnim = useRef(new Animated.Value(0)).current;
  const playPressAnim = useRef(new Animated.Value(0)).current;
  const playShapeAnim = useRef(new Animated.Value(0)).current;
  const nextPressAnim = useRef(new Animated.Value(0)).current;
  const miniNextScale = useRef(new Animated.Value(1)).current;
  const miniPlayScale = useRef(new Animated.Value(1)).current;
  const animateMiniPress = useCallback((anim: Animated.Value, toValue: number) => {
    Animated.spring(anim, {
      toValue,
      damping: 14,
      stiffness: 320,
      mass: 0.6,
      useNativeDriver: true,
    }).start();
  }, []);
  const animateControlPress = useCallback((anim: Animated.Value, toValue: number) => {
    Animated.spring(anim, {
      toValue,
      damping: 18,
      stiffness: 260,
      mass: 0.7,
      useNativeDriver: false,
    }).start();
  }, []);
  const inlineLyricsScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const lyricLineYRef = useRef<Record<number, number>>({});
  const lastScrolledLyricRef = useRef(-1);
  const inlineLyricsHeightRef = useRef(260);
  const isExpandedRef = useRef(false);
  const gestureTickedRef = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const userData = useUserData();
  const activeDownloads = useActiveDownloads();
  const liked = userData.likedSongs.some(item => item.id === track.id && item.liked);
  const downloaded = userData.downloads.some(item => item.id === track.id);
  const activeDownload = activeDownloads[track.id];
  const isDownloading = activeDownload?.status === 'downloading';
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [fallbackDuration, setFallbackDuration] = useState(0);
  const [queue, setQueue] = useState<TrackItem[]>(queueOverride?.length ? queueOverride : [track]);
  const [trackBarWidth, setTrackBarWidth] = useState(width - 44);
  const [artStageHeight, setArtStageHeight] = useState(height * 0.45);
  const [scrubRatio, setScrubRatio] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsInline, setLyricsInline] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [palette, setPalette] = useState<ArtworkPalette>({
    accent: '#FFFFFF',
    onAccent: '#0A0A0A',
    tonal: 'rgba(255, 255, 255, 0.1)',
  });
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackBarWidthRef = useRef(width - 44);
  const scrubRatioRef = useRef<number | null>(null);
  const scrubStartXRef = useRef(0);
  const durationRef = useRef(0);
  const trackRef = useRef(track);
  const statusRef = useRef(status);
  const queueRef = useRef<TrackItem[]>(queueOverride?.length ? queueOverride : [track]);
  const curatedQueueRef = useRef(Boolean(queueOverride?.length));
  const offlineQueueOnlyRef = useRef(queueOfflineOnly);
  const curatedTailLoadedRef = useRef(false);
  const queueLoadRef = useRef<Promise<TrackItem[]> | null>(null);
  const requestIdRef = useRef(0);
  const resumePosRef = useRef(0);
  const lastPosRef = useRef(0);
  const activeClientIdRef = useRef<string | undefined>(undefined);
  const recoveryAttemptsRef = useRef(0);
  const prevTrackIdRef = useRef(track.id);
  const isInitialMountRef = useRef(true);
  const metaSyncedForTrackRef = useRef('');
  const modalOpenRef = useRef(false);
  modalOpenRef.current = optionsOpen || queueOpen || lyricsOpen || sleepModalOpen;
  const hydratedTrackRef = useRef('');
  const visitedBackIdsRef = useRef<Set<string>>(new Set());
  const goingBackRef = useRef(false);
  const lastTrackedRef = useRef<TrackItem>(track);
  const pendingCacheRef = useRef<{
    song: TrackItem;
    url: string;
    userAgent: string;
    mimeType: string;
    durationSec: number;
    started: boolean;
  } | null>(null);
  const latestPlaybackRef = useRef({ track, positionSec: 0, wasPlaying: false });
  const lastPersistedAtRef = useRef(0);
  const playing = status.playing;
  const elapsed = status.currentTime ?? 0;
  const duration = status.duration > 0 ? status.duration : fallbackDuration;

  trackBarWidthRef.current = trackBarWidth;
  durationRef.current = duration;
  trackRef.current = track;
  statusRef.current = status;

  useEffect(() => {
    if (elapsed > 0) lastPosRef.current = elapsed;
    const pending = pendingCacheRef.current;
    if (pending && !pending.started && status.playing && !buffering) {
      const threshold = Math.min(25, Math.max(8, pending.durationSec > 0 ? pending.durationSec / 3 : 20));
      if (elapsed >= threshold) {
        pending.started = true;
        cacheSongInBackground(pending.song, pending.url, pending.userAgent, pending.mimeType);
      }
    }
    latestPlaybackRef.current = { track, positionSec: elapsed, wasPlaying: status.playing };
    if (hydratedTrackRef.current !== track.id) return;
    const now = Date.now();
    if (now - lastPersistedAtRef.current < 1600) return;
    lastPersistedAtRef.current = now;
    void savePlaybackState({ track, positionSec: elapsed, wasPlaying: status.playing, updatedAt: now });
  }, [elapsed, status.playing, track]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') return;
      const latest = latestPlaybackRef.current;
      if (hydratedTrackRef.current !== latest.track.id) return;
      const now = Date.now();
      lastPersistedAtRef.current = now;
      void savePlaybackState({ ...latest, updatedAt: now });
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setMusicPlayingForTimer(playing);
    onPlayingChange?.(playing);
    Animated.spring(playShapeAnim, {
      toValue: playing ? 1 : 0,
      damping: 16,
      stiffness: 240,
      mass: 0.7,
      useNativeDriver: false,
    }).start();
  }, [playing, onPlayingChange, playShapeAnim]);

  useEffect(() => {
    onBufferingChange?.(buffering || status.isBuffering);
  }, [buffering, status.isBuffering, onBufferingChange]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    curatedQueueRef.current = Boolean(queueOverride?.length);
    offlineQueueOnlyRef.current = queueOfflineOnly;
    curatedTailLoadedRef.current = false;
    if (queueOverride?.length) {
      queueRef.current = queueOverride;
      setQueue(queueOverride);
    }
  }, [queueOverride, queueOfflineOnly]);

  useEffect(() => {
    Animated.timing(likeAnim, {
      toValue: liked ? 1 : 0,
      duration: 180,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: false,
    }).start();
  }, [liked, likeAnim]);

  useEffect(() => {
    Animated.timing(downloadAnim, {
      toValue: downloaded ? 1 : 0,
      duration: 180,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: false,
    }).start();
  }, [downloaded, downloadAnim]);

  useEffect(() => {
    Animated.timing(lyricsBtnAnim, {
      toValue: lyricsInline ? 1 : 0,
      duration: 180,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: false,
    }).start();
    Animated.timing(lyricsModeAnim, {
      toValue: lyricsInline ? 1 : 0,
      duration: 320,
      easing: M3_EASE,
      useNativeDriver: true,
    }).start();
  }, [lyricsInline, lyricsBtnAnim, lyricsModeAnim]);

  useEffect(() => {
    let active = true;
    getArtworkPalette(toHdArtworkUrl(track.artworkUrl))
      .then(p => {
        if (active) setPalette(p);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [track.artworkUrl]);

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 420,
      easing: Easing.bezier(0.05, 0.7, 0.1, 1),
      useNativeDriver: true,
    }).start();
  }, [enterAnim]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    pendingCacheRef.current = null;
    cancelBackgroundCache(track.id);
    setScrubRatio(null);
    scrubRatioRef.current = null;
    setLyrics(null);
    setLyricsLoading(true);
    setLyricsInline(false);
    lyricLineYRef.current = {};
    lastScrolledLyricRef.current = -1;
    setFallbackDuration(0);
    hydratedTrackRef.current = '';
    if (prevTrackIdRef.current !== track.id) {
      prevTrackIdRef.current = track.id;
      recoveryAttemptsRef.current = 0;
      lastPosRef.current = 0;
    }
    const controller = new AbortController();
    player.pause();

    const currentQueue = queueRef.current;
    const inQueueIdx = currentQueue.findIndex(
      q => q.id === track.id || (track.videoId && q.videoId === track.videoId),
    );
    const needsQueueFetch =
      !offlineQueueOnlyRef.current && (
      (curatedQueueRef.current && !curatedTailLoadedRef.current) ||
      currentQueue.length <= 1 ||
      inQueueIdx < 0 ||
      inQueueIdx >= currentQueue.length - 3
      );

    if (inQueueIdx >= 0 && currentQueue.length > 1) {
      const upcomingIds: string[] = [];
      for (const offset of [1, 2, -1]) {
        const idx = (inQueueIdx + offset + currentQueue.length) % currentQueue.length;
        const vid = currentQueue[idx]?.videoId;
        if (vid) upcomingIds.push(vid);
      }
      prefetchAudioStreams(upcomingIds);
    }

    const cachedImmediate = track.videoId ? getCachedStream(track.videoId) : null;
    setBuffering(!cachedImmediate);

    async function loadAndPlay() {
      try {
        const savedPlayback = await loadPlaybackState();
        const savedTrack = savedPlayback?.track.id === track.id ? savedPlayback : null;
        const resumePosition = savedTrack?.positionSec ?? 0;
        const shouldResumePlaying = isInitialMountRef.current && savedTrack ? false : true;
        isInitialMountRef.current = false;
        resumePosRef.current = resumePosition;
        lastPosRef.current = resumePosition;
        latestPlaybackRef.current = { track, positionSec: resumePosition, wasPlaying: shouldResumePlaying };
        const localOfflineUri = getBestPlayableLocalUri(track.id);
        if (offlineQueueOnlyRef.current && !localOfflineUri) {
          setBuffering(false);
          showTopToast('Cached audio is unavailable on this device');
          return;
        }
        let targetVideoId = track.videoId;
        if (!targetVideoId && !localOfflineUri && !offlineQueueOnlyRef.current) {
          const results = await searchYouTubeMusicSongs(`${track.title} ${track.artistName}`, controller.signal);
          targetVideoId = results[0]?.videoId;
        }
        if ((!targetVideoId && !localOfflineUri) || controller.signal.aborted || reqId !== requestIdRef.current) {
          if (reqId === requestIdRef.current) setBuffering(false);
          return;
        }

        if (targetVideoId && !offlineQueueOnlyRef.current) fetchSyncedLyricsLrc(track.title, track.artistName, undefined, controller.signal)
          .then(synced => {
            if (controller.signal.aborted || !synced) return;
            lyricLineYRef.current = {};
            lastScrolledLyricRef.current = -1;
            setLyrics(synced);
            setLyricsLoading(false);
          })
          .catch(() => undefined);

        const queueRequest = !offlineQueueOnlyRef.current && targetVideoId
          ? fetchUpNextQueue(targetVideoId, controller.signal).then(({ queue: fetched, lyricsBrowseId }) => {
              const fetchedTracks = fetched.map(s => ({
                id: s.id,
                videoId: s.videoId,
                title: s.name,
                artistName: s.artistName,
                artworkUrl: s.artworkUrl,
              }));
              const mapped = fetchedTracks.some(item => item.videoId === targetVideoId)
                ? fetchedTracks
                : [track, ...fetchedTracks];
              return { mapped, lyricsBrowseId };
            })
          : Promise.resolve({ mapped: [] as TrackItem[], lyricsBrowseId: null });
        queueLoadRef.current = queueRequest.then(({ mapped }) => mapped);
        queueRequest
          .then(({ mapped, lyricsBrowseId }) => {
            if (controller.signal.aborted) return;
            if (needsQueueFetch && mapped.length > 0) {
              const nextQueue = curatedQueueRef.current
                ? appendRandomTracks(queueRef.current, mapped)
                : mapped;
              if (curatedQueueRef.current && nextQueue.length > queueRef.current.length) {
                curatedTailLoadedRef.current = true;
              }
              queueRef.current = nextQueue;
              setQueue(nextQueue);
              const nextIds = nextQueue
                .slice(-1)
                .map(item => item.videoId)
                .filter((id): id is string => Boolean(id));
              prefetchAudioStreams(nextIds);
            }
            if (lyricsBrowseId) {
              fetchSongLyrics(lyricsBrowseId, controller.signal)
                .then(l => {
                  if (!controller.signal.aborted && l) {
                    setLyrics(prev => {
                      if (prev && prev.timed.length > 0 && l.timed.length === 0) return prev;
                      lyricLineYRef.current = {};
                      lastScrolledLyricRef.current = -1;
                      return l;
                    });
                  }
                })
                .catch(() => undefined)
                .finally(() => {
                  if (!controller.signal.aborted) setLyricsLoading(false);
                });
            } else {
              setLyricsLoading(false);
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) setLyricsLoading(false);
          });

        if (localOfflineUri) {
          player.replace({ uri: localOfflineUri });
          hydratedTrackRef.current = track.id;
          lastPersistedAtRef.current = Date.now();
          if (resumePosRef.current > 1) {
            player.seekTo(resumePosRef.current).catch(() => undefined);
            resumePosRef.current = 0;
          }
          const hdArtworkUrl = toHdArtworkUrl(track.artworkUrl);
          player.setActiveForLockScreen(
            true,
            {
              title: track.title,
              artist: track.artistName,
              artworkUrl: hdArtworkUrl,
              isLiked: liked,
            },
            {
              showNextTrack: true,
              showPreviousTrack: false,
              showLike: true,
              showSeekForward: false,
              showSeekBackward: false,
            },
          );
          player.loop = repeat;
          if (shouldResumePlaying) {
            player.play();
            recordSongPlay({
              id: track.id,
              videoId: targetVideoId,
              title: track.title,
              artistName: track.artistName,
              artworkUrl: track.artworkUrl,
            });
          } else {
            player.pause();
          }
          setBuffering(false);
          return;
        }

        if (!targetVideoId) {
          setBuffering(false);
          return;
        }
        const resolved = cachedImmediate ?? (await resolveAudioStream(targetVideoId, controller.signal));
        if (!resolved || controller.signal.aborted || reqId !== requestIdRef.current) {
          if (reqId === requestIdRef.current) setBuffering(false);
          return;
        }
        pendingCacheRef.current = {
          song: {
            id: track.id,
            videoId: targetVideoId,
            title: track.title,
            artistName: track.artistName,
            artworkUrl: track.artworkUrl,
          },
          url: resolved.url,
          userAgent: resolved.userAgent,
          mimeType: resolved.mimeType,
          durationSec: resolved.durationSec,
          started: false,
        };
        if (shouldResumePlaying) {
          recordSongPlay({
            id: track.id,
            videoId: targetVideoId,
            title: track.title,
            artistName: track.artistName,
            artworkUrl: track.artworkUrl,
          });
        }
        setFallbackDuration(resolved.durationSec);
        activeClientIdRef.current = resolved.clientId;
        if (resolved.directOk) {
          player.replace({
            uri: resolved.url,
            headers: { 'User-Agent': resolved.userAgent },
          });
        } else {
          const playableUri = getProxiedStreamUrl(
            resolved.url,
            resolved.userAgent,
            resolved.contentLength,
            resolved.mimeType,
            track.id,
          );
          player.replace({ uri: playableUri });
        }
        hydratedTrackRef.current = track.id;
        lastPersistedAtRef.current = Date.now();
        if (resumePosRef.current > 1) {
          player.seekTo(resumePosRef.current).catch(() => undefined);
          resumePosRef.current = 0;
        }
        const hdArtworkUrl = toHdArtworkUrl(track.artworkUrl);
        const lockScreenMetadata = {
          title: track.title,
          artist: track.artistName,
          artworkUrl: hdArtworkUrl,
          isLiked: liked,
          durationMs: Math.round(resolved.durationSec * 1000),
        };
        player.setActiveForLockScreen(
          true,
          lockScreenMetadata,
          {
            showNextTrack: true,
            showPreviousTrack: false,
            showLike: true,
            showSeekForward: false,
            showSeekBackward: false,
          },
        );
        player.loop = repeat;
        if (shouldResumePlaying) player.play();
        else player.pause();
      } catch (err) {
        if (!controller.signal.aborted && reqId === requestIdRef.current) {
          const raw = err instanceof Error ? err.message : '';
          const msg = raw
            ? `Playback error: ${raw}`
            : 'Playback error: Slow or unavailable network. Please try again.';
          showTopToast(msg);
        }
      } finally {
        if (!controller.signal.aborted && reqId === requestIdRef.current) setBuffering(false);
      }
    }

    void loadAndPlay();
    return () => {
      controller.abort();
    };
  }, [track, player, reloadNonce]);

  useEffect(() => {
    player.loop = repeat;
  }, [repeat, player]);

  useEffect(() => {
    const lockScreenDuration = status.duration > 0 ? status.duration : fallbackDuration;
    const syncKey = `${track.id}:${liked ? 1 : 0}:${Math.round(lockScreenDuration * 1000)}`;
    if (lockScreenDuration > 0 && metaSyncedForTrackRef.current !== syncKey) {
      metaSyncedForTrackRef.current = syncKey;
      const lockScreenMetadata = {
        title: track.title,
        artist: track.artistName,
        artworkUrl: toHdArtworkUrl(track.artworkUrl),
        isLiked: liked,
        durationMs: Math.round(lockScreenDuration * 1000),
      };
      player.updateLockScreenMetadata(lockScreenMetadata);
    }
  }, [status.duration, fallbackDuration, liked, track, player]);

  useEffect(() => {
    if (status.didJustFinish && !repeat) {
      skip(1);
    }
  }, [status.didJustFinish, repeat]);

  useAppBackHandler(expanded, closeSheet);
  useAppBackHandler(expanded && lyricsInline, () => setLyricsInline(false));

  useEffect(() => {
    if (status.playbackState === 'error' && recoveryAttemptsRef.current < 2) {
      recoveryAttemptsRef.current += 1;
      if (track.videoId) reportPlaybackFailure(track.videoId, activeClientIdRef.current);
      resumePosRef.current = lastPosRef.current;
      setReloadNonce(n => n + 1);
    }
  }, [status.playbackState, track.videoId]);

  function togglePlay() {
    if (playing) {
      try {
        player.pause();
      } catch {
        return;
      }
      return;
    }
    const start = () => {
      const reloadFromLastPosition = () => {
        if (track.videoId) invalidateStream(track.videoId);
        resumePosRef.current = lastPosRef.current;
        setReloadNonce(n => n + 1);
      };
      try {
        if (!status.isLoaded || status.duration <= 0 || status.playbackState === 'failed' || status.error) {
          reloadFromLastPosition();
          return;
        }
        player.play();
      } catch {
        reloadFromLastPosition();
      }
    };
    if (onBeforePlay) {
      void onBeforePlay()
        .then(allowed => {
          if (allowed) start();
        })
        .catch(() => undefined);
      return;
    }
    start();
  }

  function openSheet(fromGesture?: unknown) {
    const viaGesture = fromGesture === true;
    if (!isExpandedRef.current && (!viaGesture || !gestureTickedRef.current)) {
      Vibration.vibrate(12);
    }
    isExpandedRef.current = true;
    setExpanded(true);
    expand.stopAnimation();
    Animated.timing(expand, {
      toValue: 1,
      duration: 320,
      easing: M3_EASE,
      useNativeDriver: true,
    }).start();
  }

  function closeSheet(fromGesture?: unknown) {
    const viaGesture = fromGesture === true;
    if (isExpandedRef.current && (!viaGesture || !gestureTickedRef.current)) {
      Vibration.vibrate(10);
    }
    expand.stopAnimation();
    Animated.timing(expand, {
      toValue: 0,
      duration: 280,
      easing: M3_EASE,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      isExpandedRef.current = false;
      setExpanded(false);
    });
  }

  function toggleLike() {
    Vibration.vibrate(10);
    toggleLikedSong({
      id: track.id,
      videoId: track.videoId,
      title: track.title,
      artistName: track.artistName,
      artworkUrl: track.artworkUrl,
    });
    likeScale.setValue(0.74);
    Animated.spring(likeScale, {
      toValue: 1,
      speed: 22,
      bounciness: 12,
      useNativeDriver: true,
    }).start();
  }

  function handleDownloadPress() {
    Vibration.vibrate(10);
    if (downloaded) {
      deleteSongDownload(track.id);
      return;
    }
    if (isDownloading) return;
    void startSongDownload({
      id: track.id,
      videoId: track.videoId,
      title: track.title,
      artistName: track.artistName,
      artworkUrl: track.artworkUrl,
    });
  }

  useEffect(() => {
    if (lastTrackedRef.current.id !== track.id) {
      if (!goingBackRef.current) {
        visitedBackIdsRef.current.clear();
      }
      goingBackRef.current = false;
      lastTrackedRef.current = track;
    }
  }, [track]);

  async function skip(delta: number) {
    const activeTrack = trackRef.current;
    if (delta < 0) {
      const history = userData.playedSongsHistory;
      visitedBackIdsRef.current.add(activeTrack.id);
      const prevSong = history.find(
        item => item.id !== activeTrack.id && !visitedBackIdsRef.current.has(item.id),
      );
      if (prevSong) {
        goingBackRef.current = true;
        onChangeTrack({
          id: prevSong.id,
          videoId: prevSong.videoId,
          title: prevSong.title,
          artistName: prevSong.artistName,
          artworkUrl: prevSong.artworkUrl,
        });
        return;
      }
      visitedBackIdsRef.current.clear();
      player.seekTo(0).catch(() => undefined);
      return;
    }
    let currentQueue = queueRef.current;
    if (currentQueue.length < 2 && activeTrack.videoId && !offlineQueueOnlyRef.current) {
      try {
        const fetched = await (queueLoadRef.current ?? fetchUpNextQueue(activeTrack.videoId).then(({ queue: songs }) => songs.map(song => ({
          id: song.id,
          videoId: song.videoId,
          title: song.name,
          artistName: song.artistName,
          artworkUrl: song.artworkUrl,
        }))));
        if (trackRef.current.id !== activeTrack.id) return;
        if (fetched.length > 0) {
          const activeExists = fetched.some(item => item.id === activeTrack.id || item.videoId === activeTrack.videoId);
          currentQueue = activeExists ? fetched : [activeTrack, ...fetched];
          queueRef.current = currentQueue;
          setQueue(currentQueue);
        }
      } catch {
        currentQueue = queueRef.current;
      }
    }
    const idx = currentQueue.findIndex(q => q.id === activeTrack.id || (activeTrack.videoId && q.videoId === activeTrack.videoId));
    const current = idx >= 0 ? idx : -1;
    if (currentQueue.length < 2 || current < 0) return;
    const nextIdx = shuffle
      ? Math.floor(Math.random() * (currentQueue.length - 1))
      : curatedQueueRef.current && delta > 0
        ? current + delta
        : (current + delta + currentQueue.length) % currentQueue.length;
    const targetIndex = shuffle && nextIdx >= current ? nextIdx + 1 : nextIdx;
    const nextTrack = currentQueue[targetIndex];
    if (nextTrack && nextTrack.id !== activeTrack.id) onChangeTrack(nextTrack);
  }

  const skipRef = useRef(skip);
  skipRef.current = skip;

  useEffect(() => {
    const subNext = player.addListener('remoteNext', () => {
      skipRef.current(1);
    });
    const subPrev = player.addListener('remotePrevious', () => {
      skipRef.current(-1);
    });
    const subLike = player.addListener('remoteToggleLike', () => {
      toggleLike();
    });
    return () => {
      subNext.remove();
      subPrev.remove();
      subLike.remove();
    };
  }, [player]);

  function handleShare() {
    const shareUrl = track.videoId ? `https://music.youtube.com/watch?v=${track.videoId}` : '';
    const message = shareUrl
      ? `${track.title} — ${track.artistName}\n${shareUrl}`
      : `${track.title} — ${track.artistName}`;
    Share.share({ message }).catch(() => undefined);
  }

  function handleSleepTimer(minutes: number | null) {
    if (sleepTimerRef.current) {
      clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    setSleepMinutes(minutes);
    if (minutes !== null && minutes > 0) {
      sleepTimerRef.current = setTimeout(() => {
        player.pause();
        setSleepMinutes(null);
        sleepTimerRef.current = null;
      }, minutes * 60 * 1000);
    }
  }

  useEffect(() => {
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        !modalOpenRef.current && Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4,
      onPanResponderGrant: () => {
        gestureTickedRef.current = false;
      },
      onPanResponderMove: (_, g) => {
        if (!isExpandedRef.current && g.dy < 0) {
          const p = Math.min(1, Math.max(0, -g.dy / (height * 0.5)));
          expand.setValue(p);
          if (g.dy < -60 && !gestureTickedRef.current) {
            gestureTickedRef.current = true;
            Vibration.vibrate(12);
          } else if (g.dy >= -60 && gestureTickedRef.current) {
            gestureTickedRef.current = false;
          }
        } else if (isExpandedRef.current && g.dy > 0) {
          const p = Math.min(1, Math.max(0, 1 - g.dy / (height * 0.5)));
          expand.setValue(p);
          if (g.dy > 64 && !gestureTickedRef.current) {
            gestureTickedRef.current = true;
            Vibration.vibrate(10);
          } else if (g.dy <= 64 && gestureTickedRef.current) {
            gestureTickedRef.current = false;
          }
        }
      },
      onPanResponderRelease: (_, g) => {
        if (!isExpandedRef.current) {
          if (g.dy < -60 || g.vy < -0.5) openSheet(true);
          else closeSheet(true);
        } else {
          if (g.dy > 64 || g.vy > 0.35) closeSheet(true);
          else openSheet(true);
        }
        gestureTickedRef.current = false;
      },
    }),
  ).current;

  const commitSeek = (ratio: number) => {
    const d = durationRef.current;
    if (d <= 0) return;
    const target = Math.max(0, Math.min(1, ratio)) * d;
    lastPosRef.current = target;
    const curStatus = statusRef.current;
    const curTrack = trackRef.current;
    if (!curStatus.isLoaded || curStatus.duration <= 0) {
      if (curTrack.videoId) invalidateStream(curTrack.videoId);
      resumePosRef.current = target;
      setReloadNonce(n => n + 1);
      return;
    }
    player.seekTo(target).catch(() => undefined);
  };

  const seekPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        const w = trackBarWidthRef.current;
        if (w <= 0) return;
        scrubStartXRef.current = e.nativeEvent.locationX;
        const r = Math.max(0, Math.min(1, e.nativeEvent.locationX / w));
        scrubRatioRef.current = r;
        setScrubRatio(r);
      },
      onPanResponderMove: (_, g) => {
        const w = trackBarWidthRef.current;
        if (w <= 0) return;
        const r = Math.max(0, Math.min(1, (scrubStartXRef.current + g.dx) / w));
        scrubRatioRef.current = r;
        setScrubRatio(r);
      },
      onPanResponderRelease: () => {
        const finalRatio = scrubRatioRef.current;
        scrubRatioRef.current = null;
        setScrubRatio(null);
        if (finalRatio !== null) commitSeek(finalRatio);
      },
      onPanResponderTerminate: () => {
        const finalRatio = scrubRatioRef.current;
        scrubRatioRef.current = null;
        setScrubRatio(null);
        if (finalRatio !== null) commitSeek(finalRatio);
      },
    }),
  ).current;

  const miniBottom = bottomInsetOffset;
  const miniTranslateY = expand.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [0, 12, 24],
  });
  const fullTranslateY = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [Math.max(0, height - miniBottom - MINI_HEIGHT), 0],
  });
  const miniOpacity = expand.interpolate({
    inputRange: [0, 0.16, 0.48, 1],
    outputRange: [1, 1, 0.28, 0],
  });
  const fullOpacity = expand.interpolate({
    inputRange: [0, 0.12, 0.64, 1],
    outputRange: [0, 0.12, 1, 1],
  });

  const enterTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });
  const enterScale = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  const artSize = Math.min(width - 44, height * 0.42);
  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 0;
  const isBusy = buffering || status.isBuffering;

  let activeLyricIdx = 0;
  if (lyrics && lyrics.lines.length > 0) {
    if (lyrics.timed.length > 0) {
      const ms = elapsed * 1000;
      for (let j = 0; j < lyrics.timed.length; j++) {
        if (lyrics.timed[j].timeMs <= ms) activeLyricIdx = j;
        else break;
      }
    } else if (duration > 0) {
      activeLyricIdx = Math.min(
        lyrics.lines.length - 1,
        Math.max(0, Math.floor((elapsed / duration) * lyrics.lines.length)),
      );
    }
  }

  useEffect(() => {
    if (!lyricsInline || !lyrics?.lines.length) return;
    if (lastScrolledLyricRef.current === activeLyricIdx) return;
    const targetY = lyricLineYRef.current[activeLyricIdx];
    if (targetY !== undefined) {
      lastScrolledLyricRef.current = activeLyricIdx;
      inlineLyricsScrollRef.current?.scrollTo({
        y: Math.max(0, targetY - inlineLyricsHeightRef.current * 0.36),
        animated: true,
      });
    }
  }, [activeLyricIdx, lyricsInline, lyrics]);

  const thumbTargetScale = 44 / Math.max(artSize, 44);
  const artShiftX = lyricsModeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -(width / 2 - 44)],
  });
  const artShiftY = lyricsModeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, artStageHeight / 2 + 22],
  });
  const artScale = lyricsModeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, thumbTargetScale],
  });
  const artOpacity = lyricsModeAnim.interpolate({
    inputRange: [0, 0.85, 1],
    outputRange: [1, 0.9, 0],
  });
  const lyricsShiftY = lyricsModeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 40,
          opacity: enterAnim,
          transform: [{ translateY: enterTranslateY }, { scale: enterScale }],
        },
      ]}
    >
      <Animated.View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, styles.sheet]}
      >
        <Animated.View
          pointerEvents={expanded ? 'none' : 'auto'}
          {...panResponder.panHandlers}
          style={[
            styles.miniLayer,
            {
              bottom: miniBottom,
              height: MINI_HEIGHT,
              opacity: miniOpacity,
              transform: [{ translateY: miniTranslateY }],
            },
          ]}
        >
          <View pointerEvents="none" style={styles.miniProgressWrap}>
            <WavyProgressBar progress={progressRatio} playing={playing} indicatorColor={palette.accent} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open player for ${track.title}`}
            onPress={openSheet}
            style={styles.miniRow}
          >
            <View style={styles.miniArtWrap}>
              <Image
                source={{ uri: track.artworkUrl }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={0}
                style={styles.image}
              />
            </View>
            <View style={styles.miniMeta}>
              <Text numberOfLines={1} style={styles.miniTitle}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={styles.miniArtist}>
                {track.artistName}
              </Text>
            </View>
            <View style={styles.miniControls}>
              <Animated.View style={{ transform: [{ scale: miniNextScale }] }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next track"
                  onPress={() => skip(1)}
                  onPressIn={() => animateMiniPress(miniNextScale, 0.82)}
                  onPressOut={() => animateMiniPress(miniNextScale, 1)}
                  style={styles.miniIconBtn}
                >
                  <Ionicons name="play-skip-forward" size={22} color={palette.accent} />
                </Pressable>
              </Animated.View>
              <Animated.View style={{ transform: [{ scale: miniPlayScale }] }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={playing ? 'Pause' : 'Play'}
                  onPress={togglePlay}
                  onPressIn={() => animateMiniPress(miniPlayScale, 0.82)}
                  onPressOut={() => animateMiniPress(miniPlayScale, 1)}
                  style={styles.miniIconBtn}
                >
                  {isBusy ? (
                    <M3LoadingIndicator size={24} color={palette.accent} />
                  ) : (
                    <Ionicons name={playing ? 'pause' : 'play'} size={24} color={palette.accent} />
                  )}
                </Pressable>
              </Animated.View>
            </View>
          </Pressable>
        </Animated.View>

        <Animated.View
          pointerEvents={expanded ? 'auto' : 'none'}
          {...panResponder.panHandlers}
          style={[
            StyleSheet.absoluteFill,
            styles.fullLayer,
            {
              opacity: fullOpacity,
              paddingTop: insets.top + 10,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              transform: [{ translateY: fullTranslateY }],
            },
          ]}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
              contentFit="cover"
              blurRadius={70}
              cachePolicy="memory-disk"
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={['rgba(8, 8, 12, 0.56)', 'rgba(8, 8, 12, 0.84)', '#0B0B0E']}
              locations={[0, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
          </View>
          <View style={styles.topBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Minimize player"
              onPress={closeSheet}
              android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
              style={[styles.tonalCircle, { backgroundColor: palette.tonal }]}
            >
              <Ionicons name="chevron-down" size={22} color={palette.accent} />
            </Pressable>

            <View style={styles.titleActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share"
                onPress={handleShare}
                android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                style={[styles.tonalPillLeft, { backgroundColor: palette.tonal }]}
              >
                <Ionicons name="share-outline" size={19} color={palette.accent} />
              </Pressable>
              <Animated.View
                style={[
                  styles.tonalPillMid,
                  {
                    width: downloadAnim.interpolate({ inputRange: [0, 1], outputRange: [44, 52] }),
                    borderRadius: downloadAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 20] }),
                    backgroundColor: downloadAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [palette.tonal, palette.accent],
                    }),
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={downloaded ? 'Downloaded' : isDownloading ? 'Downloading song' : 'Download song'}
                  onPress={handleDownloadPress}
                  android_ripple={{ color: palette.accent, borderless: false, foreground: true }}
                  style={styles.pillFillPress}
                >
                  {isDownloading ? (
                    <CircularProgressRing
                      progress={activeDownload?.progress ?? 0}
                      size={22}
                      stroke={2.5}
                      color={palette.accent}
                      trackColor="rgba(255, 255, 255, 0.18)"
                      showPercent
                      textColor={palette.accent}
                    />
                  ) : (
                    <MaterialIcons
                      name={downloaded ? 'download-done' : 'download'}
                      size={20}
                      color={downloaded ? palette.onAccent : palette.accent}
                    />
                  )}
                </Pressable>
              </Animated.View>
              <Animated.View
                style={[
                  styles.tonalPillRight,
                  {
                    width: likeAnim.interpolate({ inputRange: [0, 1], outputRange: [44, 52] }),
                    borderTopLeftRadius: likeAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 20] }),
                    borderBottomLeftRadius: likeAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 20] }),
                    backgroundColor: likeAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [palette.tonal, palette.accent],
                    }),
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={liked ? 'Unlike song' : 'Like song'}
                  onPress={toggleLike}
                  android_ripple={{ color: palette.accent, borderless: false, foreground: true }}
                  style={styles.pillFillPress}
                >
                  <Animated.View style={{ transform: [{ scale: likeScale }] }}>
                    <MaterialIcons
                      name={liked ? 'favorite' : 'favorite-border'}
                      size={20}
                      color={liked ? palette.onAccent : palette.accent}
                    />
                  </Animated.View>
                </Pressable>
              </Animated.View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More options"
              onPress={() => setOptionsOpen(true)}
              android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
              style={[styles.tonalCircle, { backgroundColor: palette.tonal }]}
            >
              <MaterialIcons name="more-vert" size={20} color={palette.accent} />
            </Pressable>
          </View>

          <View
            style={styles.artStage}
            onLayout={e => setArtStageHeight(e.nativeEvent.layout.height)}
          >
            <Animated.View
              pointerEvents={lyricsInline ? 'auto' : 'none'}
              onLayout={e => {
                inlineLyricsHeightRef.current = e.nativeEvent.layout.height;
              }}
              style={[
                styles.inlineLyricsWrap,
                {
                  opacity: lyricsModeAnim,
                  transform: [{ translateY: lyricsShiftY }],
                },
              ]}
            >
              {lyricsLoading && !lyrics ? (
                <View style={styles.inlineLyricsCenter}>
                  <M3LoadingIndicator size={34} color={palette.accent} />
                </View>
              ) : lyrics && lyrics.lines.length > 0 ? (
                <ScrollView
                  ref={inlineLyricsScrollRef}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.inlineLyricsContent}
                >
                  {lyrics.lines.map((line, i) => {
                    const timedItem = lyrics.timed[i];
                    const isActive = i === activeLyricIdx;
                    return (
                      <Pressable
                        key={`${i}-${line.slice(0, 12)}`}
                        onLayout={e => {
                          lyricLineYRef.current[i] = e.nativeEvent.layout.y;
                        }}
                        onPress={() => {
                          if (timedItem) {
                            lastPosRef.current = timedItem.timeMs / 1000;
                            player.seekTo(timedItem.timeMs / 1000).catch(() => undefined);
                          } else if (duration > 0) {
                            const est = (i / Math.max(1, lyrics.lines.length)) * duration;
                            lastPosRef.current = est;
                            player.seekTo(est).catch(() => undefined);
                          }
                        }}
                      >
                        <Text style={[styles.inlineLyricLine, isActive && styles.inlineLyricLineActive]}>
                          {line}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={styles.inlineLyricsCenter}>
                  <Text style={styles.inlineLyricsEmpty}>Lyrics not available</Text>
                </View>
              )}
            </Animated.View>

            <Animated.View
              pointerEvents={lyricsInline ? 'none' : 'auto'}
              style={[
                styles.artContainer,
                {
                  opacity: artOpacity,
                  transform: [
                    { translateX: artShiftX },
                    { translateY: artShiftY },
                    { scale: artScale },
                  ],
                },
              ]}
            >
              <View style={[styles.fullArtWrap, { width: artSize, height: artSize }]}>
                <Image
                  source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={150}
                  style={styles.image}
                />
              </View>
            </Animated.View>
          </View>

          <View style={styles.infoBlock}>
            {lyricsInline ? (
              <Animated.View style={[styles.inlineMetaRow, { opacity: lyricsModeAnim }]}>
                <Image
                  source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
                  contentFit="cover"
                  style={styles.inlineMetaArt}
                />
                <View style={styles.inlineMetaText}>
                  <Text numberOfLines={1} style={styles.inlineMetaTitle}>{track.title}</Text>
                  <Text numberOfLines={1} style={styles.inlineMetaArtist}>{track.artistName}</Text>
                </View>
              </Animated.View>
            ) : (
              <View style={styles.titleRow}>
                <View style={styles.titleMeta}>
                  <Text numberOfLines={1} style={styles.fullTitle}>
                    {track.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.fullArtist}>
                    {track.artistName}
                  </Text>
                </View>
              </View>
            )}

            <View
              onLayout={e => setTrackBarWidth(e.nativeEvent.layout.width)}
              {...seekPanResponder.panHandlers}
              style={styles.progressTouch}
            >
              <WavyProgressBar
                progress={scrubRatio ?? progressRatio}
                playing={playing}
                indicatorColor={palette.accent}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.progressThumb,
                  { left: `${(scrubRatio ?? progressRatio) * 100}%`, backgroundColor: palette.accent },
                ]}
              />
            </View>

            <View style={styles.timeRow}>
              <Text style={styles.timeText}>
                {formatTime(scrubRatio !== null ? scrubRatio * duration : elapsed)}
              </Text>
              <Text style={styles.timeText}>{formatTime(duration)}</Text>
            </View>

            <View style={styles.controlsRow}>
              <Animated.View
                style={[
                  styles.skipBtn,
                  {
                    backgroundColor: palette.tonal,
                    flexGrow: prevPressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
                    borderRadius: prevPressAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 18] }),
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous"
                  onPress={() => { Vibration.vibrate(10); skip(-1); }}
                  onPressIn={() => animateControlPress(prevPressAnim, 1)}
                  onPressOut={() => animateControlPress(prevPressAnim, 0)}
                  android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
                  style={styles.controlBtnPress}
                >
                  <Ionicons name="play-skip-back" size={24} color={palette.accent} />
                </Pressable>
              </Animated.View>

              <Animated.View
                style={[
                  styles.heroPlayBtn,
                  {
                    backgroundColor: palette.accent,
                    borderRadius: Animated.add(
                      playShapeAnim.interpolate({ inputRange: [0, 1], outputRange: [31, 16] }),
                      playPressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }),
                    ),
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isBusy ? 'Loading' : playing ? 'Pause' : 'Play'}
                  onPress={() => { Vibration.vibrate(10); togglePlay(); }}
                  onPressIn={() => animateControlPress(playPressAnim, 1)}
                  onPressOut={() => animateControlPress(playPressAnim, 0)}
                  android_ripple={{ color: 'rgba(10,10,10,0.18)', borderless: false, foreground: true }}
                  style={styles.heroPlayContent}
                >
                  {isBusy ? (
                    <M3LoadingIndicator size={28} color={palette.onAccent} />
                  ) : (
                    <>
                      <Ionicons name={playing ? 'pause' : 'play'} size={24} color={palette.onAccent} />
                      <Text style={[styles.heroPlayLabel, { color: palette.onAccent }]}>
                        {playing ? 'Pause' : 'Play'}
                      </Text>
                    </>
                  )}
                </Pressable>
              </Animated.View>

              <Animated.View
                style={[
                  styles.skipBtn,
                  {
                    backgroundColor: palette.tonal,
                    flexGrow: nextPressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
                    borderRadius: nextPressAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 18] }),
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next"
                  onPress={() => { Vibration.vibrate(10); skip(1); }}
                  onPressIn={() => animateControlPress(nextPressAnim, 1)}
                  onPressOut={() => animateControlPress(nextPressAnim, 0)}
                  android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
                  style={styles.controlBtnPress}
                >
                  <Ionicons name="play-skip-forward" size={24} color={palette.accent} />
                </Pressable>
              </Animated.View>
            </View>

            <View style={styles.bottomBar}>
              <View style={styles.bottomLeftRow}>
                <Animated.View
                  style={[
                    styles.lyricsPillAnim,
                    {
                      borderRadius: lyricsBtnAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 14] }),
                      backgroundColor: lyricsBtnAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [palette.tonal, palette.accent],
                      }),
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Lyrics"
                    onPress={() => {
                      Vibration.vibrate(10);
                      setLyricsInline(prev => !prev);
                    }}
                    android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                    style={styles.lyricsPillInner}
                  >
                    <MaterialIcons
                      name="lyrics"
                      size={18}
                      color={lyricsInline ? palette.onAccent : palette.accent}
                    />
                    <Text style={[styles.lyricsPillLabel, lyricsInline && { color: palette.onAccent }]}>
                      Lyrics
                    </Text>
                  </Pressable>
                </Animated.View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Queue"
                  onPress={() => {
                    Vibration.vibrate(10);
                    setQueueOpen(true);
                  }}
                  android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                  style={[
                    styles.lyricsPill,
                    { backgroundColor: queueOpen ? palette.accent : palette.tonal },
                  ]}
                >
                  <MaterialIcons
                    name="queue-music"
                    size={18}
                    color={queueOpen ? palette.onAccent : palette.accent}
                  />
                  <Text style={[styles.lyricsPillLabel, queueOpen && { color: palette.onAccent }]}>
                    Queue
                  </Text>
                </Pressable>
                {onOpenAlbum && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Album"
                    onPress={() => {
                      Vibration.vibrate(10);
                      closeSheet();
                      onOpenAlbum();
                    }}
                    android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                    style={[styles.lyricsPill, { backgroundColor: palette.tonal }]}
                  >
                    <MaterialIcons name="album" size={18} color={palette.accent} />
                    <Text style={styles.lyricsPillLabel}>Album</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          <FullLyricsModal
            visible={lyricsOpen}
            onClose={() => setLyricsOpen(false)}
            track={track}
            lyrics={lyrics}
            elapsed={elapsed}
            duration={duration}
            playing={playing}
            onTogglePlay={togglePlay}
            onSeekTo={sec => {
              lastPosRef.current = sec;
              player.seekTo(sec).catch(() => undefined);
            }}
            onShare={handleShare}
          />

          <MoreOptionsModal
            visible={optionsOpen}
            onClose={() => setOptionsOpen(false)}
            track={track}
            liked={liked}
            downloaded={downloaded}
            sleepMinutes={sleepMinutes}
            onToggleLike={toggleLike}
            onToggleDownload={handleDownloadPress}
            onShare={handleShare}
            onOpenLyrics={() => setLyricsOpen(true)}
            onOpenQueue={() => setQueueOpen(true)}
            onSetSleepTimer={handleSleepTimer}
          />

          <QueueModal
            visible={queueOpen}
            onClose={() => setQueueOpen(false)}
            currentTrack={track}
            queue={queue}
            shuffle={shuffle}
            repeat={repeat}
            sleepActive={Boolean(sleepMinutes)}
            onToggleShuffle={() => setShuffle(prev => !prev)}
            onToggleRepeat={() => setRepeat(prev => !prev)}
            onOpenSleep={() => setSleepModalOpen(true)}
            onSelectTrack={onChangeTrack}
          />

          <SleepTimerModal
            visible={sleepModalOpen}
            onClose={() => setSleepModalOpen(false)}
            activeMinutes={sleepMinutes}
            onStart={mins => handleSleepTimer(mins)}
            onReset={() => handleSleepTimer(null)}
          />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    zIndex: 40,
    elevation: 28,
  },
  miniLayer: {
    position: 'absolute',
    left: 8,
    right: 8,
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#101114',
    elevation: 12,
  },
  miniProgressWrap: {
    position: 'absolute',
    top: -2,
    left: 10,
    right: 10,
    zIndex: 2,
  },
  miniRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 10,
    paddingTop: 10,
    gap: 12,
  },
  miniArtWrap: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#242428',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  miniMeta: {
    flex: 1,
    gap: 2,
  },
  miniTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  miniArtist: {
    color: '#9A9AA4',
    fontSize: 12,
    fontWeight: '400',
  },
  miniControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullLayer: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tonalCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  artStage: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  artContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  fullArtWrap: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#1E1E22',
    elevation: 18,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  infoBlock: {
    gap: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: -12,
  },
  titleMeta: {
    flex: 1,
    gap: 4,
  },
  fullTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  fullArtist: {
    color: '#A1A1AA',
    fontSize: 15,
    fontWeight: '400',
  },
  titleActions: {
    flexDirection: 'row',
    gap: 4,
  },
  tonalPillLeft: {
    width: 44,
    height: 40,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tonalPillMid: {
    width: 44,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tonalPillRight: {
    width: 44,
    height: 40,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tonalPillActive: {
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderRadius: 20,
  },
  pillFillPress: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTouch: {
    height: 36,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#B8F22E',
  },
  progressThumb: {
    position: 'absolute',
    top: 7,
    width: 4,
    height: 22,
    marginLeft: -2,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -12,
  },
  timeText: {
    color: '#A1A1AA',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  skipBtn: {
    minWidth: 60,
    height: 62,
    borderRadius: 30,
    overflow: 'hidden',
  },
  controlBtnPress: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPlayBtn: {
    flex: 1,
    height: 62,
    borderRadius: 31,
    overflow: 'hidden',
  },
  heroPlayContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  heroPlayLabel: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  bottomLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  lyricsPill: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    overflow: 'hidden',
  },
  lyricsPillAnim: {
    height: 40,
    overflow: 'hidden',
  },
  lyricsPillInner: {
    height: '100%',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  lyricsPillActive: {
    backgroundColor: '#FFFFFF',
  },
  lyricsPillLabel: {
    color: '#E4E4E7',
    fontSize: 13,
    fontWeight: '600',
  },
  lyricsPillLabelActive: {
    color: '#141418',
  },
  inlineLyricsWrap: {
    flex: 1,
    paddingHorizontal: 22,
    marginTop: 8,
    overflow: 'hidden',
  },
  inlineLyricsCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineLyricsContent: {
    paddingVertical: 28,
    gap: 18,
  },
  inlineLyricLine: {
    color: 'rgba(255, 255, 255, 0.42)',
    fontSize: 23,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 31,
  },
  inlineLyricLineActive: {
    color: '#FFFFFF',
  },
  inlineLyricsEmpty: {
    color: '#71717A',
    fontSize: 15,
  },
  inlineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inlineMetaArt: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  inlineMetaText: {
    flex: 1,
    gap: 2,
  },
  inlineMetaTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  inlineMetaArtist: {
    color: '#A1A1AA',
    fontSize: 13,
  },
  inlineMetaActions: {
    flexDirection: 'row',
    gap: 4,
  },
});

export default memo(PlayerSheet);
