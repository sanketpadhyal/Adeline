import { queueTarget } from './queueTarget';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, type Ref, memo, useImperativeHandle, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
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
  isSongDownloading,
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
  invalidateStream,
  prefetchAudioStream,
  reportPlaybackFailure,
  resolveAudioStream,
} from '../youtube/streamResolver';
import WavyProgressBar from './WavyProgressBar';
import { savePlaybackState } from './playbackPersistence';

export type TrackItem = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  artworkUrl: string;
};

const M3_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const MINI_HEIGHT = 72;

const DownloadActionButton = memo(function DownloadActionButton({
  trackId,
  downloaded,
  palette,
  onPress,
}: {
  trackId: string;
  downloaded: boolean;
  palette: ArtworkPalette;
  onPress: () => void;
}) {
  const activeDownloads = useActiveDownloads();
  const activeDownload = activeDownloads[trackId];
  const isDownloading = activeDownload?.status === 'downloading';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={downloaded ? 'Downloaded' : isDownloading ? 'Downloading song' : 'Download song'}
      onPress={onPress}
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
  );
});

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

function appendTracks(queue: TrackItem[], incoming: TrackItem[], randomize: boolean): TrackItem[] {
  const knownIds = new Set(queue.flatMap(item => [item.id, item.videoId].filter((id): id is string => Boolean(id))));
  const unique = incoming.filter(item => {
    const keys = [item.id, item.videoId].filter((id): id is string => Boolean(id));
    if (keys.some(key => knownIds.has(key))) return false;
    keys.forEach(key => knownIds.add(key));
    return true;
  });
  return [...queue, ...(randomize ? shuffleTrackItems(unique) : unique)];
}

export type PlayerControls = { togglePlay: () => void };

function PlayerSheet({
  ref,
  track,
  queueOverride,
  restorePosition,
  queueOfflineOnly = false,
  bottomInsetOffset,
  onBeforePlay,
  onChangeTrack,
  onOpenAlbum,
  onPlayingChange,
  onBufferingChange,
}: {
  ref?: Ref<PlayerControls>;
  track: TrackItem;
  queueOverride: TrackItem[];
  restorePosition?: number;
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
  const player = useAudioPlayer(null, { updateInterval: 500, keepAudioSessionActive: true });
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
  const liked = userData.likedSongs.some(item => item.id === track.id && item.liked);
  const downloaded = userData.downloads.some(item => item.id === track.id);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [fallbackDuration, setFallbackDuration] = useState(0);
  const [queue, setQueue] = useState<TrackItem[]>(queueOverride);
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
  const queueRef = useRef<TrackItem[]>(queueOverride);
  const queueSourceRef = useRef(queueOverride);
  const queueLoadRef = useRef<Promise<void> | null>(null);
  const skipRequestRef = useRef(0);
  const activeVideoIdRef = useRef<string | undefined>(undefined);
  const playingLocalRef = useRef(false);
  const bypassLocalRef = useRef(false);
  const requestIdRef = useRef(0);
  const resumePosRef = useRef(0);
  const lastPosRef = useRef(0);
  const activeClientIdRef = useRef<string | undefined>(undefined);
  const recoveryAttemptsRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevTrackIdRef = useRef(track.id);
  const metaSyncedForTrackRef = useRef('');
  const modalOpenRef = useRef(false);
  modalOpenRef.current = optionsOpen || queueOpen || lyricsOpen || sleepModalOpen;
  const hydratedTrackRef = useRef('');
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
    if (hydratedTrackRef.current !== track.id || buffering) return;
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
    const now = Date.now();
    if (now - lastPersistedAtRef.current < 1600) return;
    lastPersistedAtRef.current = now;
    void savePlaybackState({ track, positionSec: elapsed, wasPlaying: status.playing, updatedAt: now });
  }, [elapsed, status.playing, track, buffering]);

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

  const canPreload = elapsed >= 1.5 && playing && !buffering && !status.isBuffering &&
    !queueOfflineOnly && !repeat && !shuffle;
  useEffect(() => {
    if (!canPreload || hydratedTrackRef.current !== track.id) return;
    const index = queue.findIndex(item => item.id === track.id);
    const next = queue[index + 1];
    if (index < 0 || !next?.videoId || getBestPlayableLocalUri(next.id)) return;
    return prefetchAudioStream(next.videoId);
  }, [queue, track.id, canPreload]);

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

  const audioModeReadyRef = useRef<Promise<void> | null>(null);

  const ensureAudioMode = useCallback(() => {
    if (!audioModeReadyRef.current) {
      audioModeReadyRef.current = setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMixPersistent',
      }).catch(() => {
        audioModeReadyRef.current = null;
      });
    }
    return audioModeReadyRef.current;
  }, []);

  useEffect(() => {
    void ensureAudioMode();
  }, [ensureAudioMode]);

  const getPlaybackOptions = useEffectEvent(() => ({ liked, repeat }));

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
    const sourceChanged = queueSourceRef.current !== queueOverride;
    if (sourceChanged) {
      queueSourceRef.current = queueOverride;
      queueRef.current = queueOverride;
      setQueue(queueOverride);
    }
    if (sourceChanged || prevTrackIdRef.current !== track.id) {
      prevTrackIdRef.current = track.id;
      recoveryAttemptsRef.current = 0;
      bypassLocalRef.current = false;
      lastPosRef.current = 0;
      resumePosRef.current = 0;
    }
    const controller = new AbortController();
    player.pause();
    activeVideoIdRef.current = track.videoId;
    activeClientIdRef.current = undefined;
    playingLocalRef.current = false;
    queueLoadRef.current = null;
    const currentQueue = queueRef.current;
    const index = currentQueue.findIndex(item => item.id === track.id);
    const needsQueueFetch = index >= currentQueue.length - 3;
    const restoring = restorePosition !== undefined && reloadNonce === 0;
    const resumePosition = restoring ? restorePosition : resumePosRef.current;
    const shouldResumePlaying = !restoring;
    resumePosRef.current = resumePosition;
    lastPosRef.current = resumePosition;
    latestPlaybackRef.current = { track, positionSec: resumePosition, wasPlaying: shouldResumePlaying };
    setBuffering(true);

    async function loadAndPlay() {
      try {
        const localOfflineUri = bypassLocalRef.current ? null : getBestPlayableLocalUri(track.id);
        if (queueOfflineOnly && !localOfflineUri) {
          throw new Error('Offline audio is unavailable on this device');
        }
        const videoIdRequest = track.videoId || queueOfflineOnly || (localOfflineUri && !needsQueueFetch)
          ? Promise.resolve(track.videoId)
          : searchYouTubeMusicSongs(track.title + ' ' + track.artistName, controller.signal)
              .then(results => results[0]?.videoId)
              .catch(() => undefined);

        const syncedLyrics = queueOfflineOnly
          ? Promise.resolve(null)
          : fetchSyncedLyricsLrc(track.title, track.artistName, undefined, controller.signal).catch(() => null);
        if (queueOfflineOnly) setLyricsLoading(false);
        void syncedLyrics.then(synced => {
          if (controller.signal.aborted || !synced) return;
          lyricLineYRef.current = {};
          lastScrolledLyricRef.current = -1;
          setLyrics(synced);
          setLyricsLoading(false);
        });

        queueLoadRef.current = videoIdRequest.then(async videoId => {
          if (!videoId || queueOfflineOnly || controller.signal.aborted) {
            if (!controller.signal.aborted) setLyricsLoading(false);
            return;
          }
          activeVideoIdRef.current = videoId;
          if (!needsQueueFetch && ((await syncedLyrics)?.timed.length || controller.signal.aborted)) return;
          const { queue: fetched, lyricsBrowseId } = await fetchUpNextQueue(videoId, controller.signal);
          if (controller.signal.aborted || reqId !== requestIdRef.current) return;
          if (needsQueueFetch) {
            const incoming = fetched
              .filter(song => song.videoId !== videoId)
              .map(song => ({
                id: song.id,
                videoId: song.videoId,
                title: song.name,
                artistName: song.artistName,
                artworkUrl: song.artworkUrl,
              }));
            const nextQueue = appendTracks(currentQueue, incoming, queueOverride.length > 1);
            if (nextQueue.length !== currentQueue.length) {
              queueRef.current = nextQueue;
              setQueue(nextQueue);
            }
          }
          if (!lyricsBrowseId) {
            setLyricsLoading(false);
            return;
          }
          void fetchSongLyrics(lyricsBrowseId, controller.signal)
            .then(result => {
              if (controller.signal.aborted || !result) return;
              lyricLineYRef.current = {};
              lastScrolledLyricRef.current = -1;
              setLyrics(prev => prev?.timed.length && !result.timed.length ? prev : result);
            })
            .catch(() => undefined)
            .finally(() => {
              if (!controller.signal.aborted) setLyricsLoading(false);
            });
        }).catch(() => {
          if (!controller.signal.aborted) setLyricsLoading(false);
        });

        const targetVideoId = localOfflineUri ? track.videoId : await videoIdRequest;
        if (controller.signal.aborted || reqId !== requestIdRef.current) return;
        if (!targetVideoId && !localOfflineUri) throw new Error('Song unavailable. Tap play to retry.');

        const song = {
          id: track.id,
          videoId: targetVideoId,
          title: track.title,
          artistName: track.artistName,
          artworkUrl: track.artworkUrl,
        };
        let durationMs: number | undefined;
        if (localOfflineUri) {
          playingLocalRef.current = true;
          player.replace({ uri: localOfflineUri });
        } else if (targetVideoId) {
          const resolved = await resolveAudioStream(targetVideoId, controller.signal);
          if (controller.signal.aborted || reqId !== requestIdRef.current) return;
          if (!resolved) throw new Error('Stream unavailable. Tap play to retry.');
          pendingCacheRef.current = {
            song,
            url: resolved.url,
            userAgent: resolved.userAgent,
            mimeType: resolved.mimeType,
            durationSec: resolved.durationSec,
            started: false,
          };
          setFallbackDuration(resolved.durationSec);
          durationMs = Math.round(resolved.durationSec * 1000);
          activeClientIdRef.current = resolved.clientId;
          const source = resolved.directOk
            ? { uri: resolved.url, headers: { 'User-Agent': resolved.userAgent } }
            : { uri: getProxiedStreamUrl(
                resolved.url,
                resolved.userAgent,
                resolved.contentLength,
                resolved.mimeType,
                track.id,
              ) };
          player.replace(source);
        }
        hydratedTrackRef.current = track.id;
        lastPersistedAtRef.current = Date.now();
        if (resumePosition > 1) {
          void player.seekTo(resumePosition).catch(() => undefined);
        }
        resumePosRef.current = 0;
        const options = getPlaybackOptions();
        player.setActiveForLockScreen(
          true,
          {
            title: track.title,
            artist: track.artistName,
            artworkUrl: toHdArtworkUrl(track.artworkUrl),
            isLiked: options.liked,
            ...(durationMs ? { durationMs } : {}),
          },
          {
            showNextTrack: true,
            showPreviousTrack: true,
            showLike: true,
            showSeekForward: false,
            showSeekBackward: false,
          },
        );
        await ensureAudioMode();
        if (controller.signal.aborted || reqId !== requestIdRef.current) return;
        player.loop = options.repeat;
        if (shouldResumePlaying) {
          player.play();
          if (!recoveryAttemptsRef.current) recordSongPlay(song);
        }
      } catch (err) {
        if (!controller.signal.aborted && reqId === requestIdRef.current) {
          if (!hydratedTrackRef.current) {
            player.replace(null);
            setLyricsLoading(false);
          }
          let isOffline = false;
          if (!playingLocalRef.current && !queueOfflineOnly) {
            try {
              const probe = new AbortController();
              const timer = setTimeout(() => probe.abort(), 1600);
              await fetch('https://clients3.google.com/generate_204', { method: 'HEAD', signal: probe.signal });
              clearTimeout(timer);
            } catch {
              isOffline = true;
            }
          }
          if (controller.signal.aborted || reqId !== requestIdRef.current) return;
          if (isOffline) {
            showTopToast('Network is turned off. You are offline.');
          } else {
            const raw = err instanceof Error ? err.message : '';
            const msg = raw
              ? `Playback error: ${raw}`
              : 'Playback error: Slow or unavailable network. Please try again.';
            showTopToast(msg);
          }
        }
      } finally {
        if (!controller.signal.aborted && reqId === requestIdRef.current) setBuffering(false);
      }
    }

    void loadAndPlay();
    return () => {
      skipRequestRef.current += 1;
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      controller.abort();
    };
  }, [track, player, reloadNonce, queueOverride, queueOfflineOnly, restorePosition, ensureAudioMode]);

  useEffect(() => {
    player.loop = repeat;
  }, [repeat, player]);

  useEffect(() => {
    if (hydratedTrackRef.current !== track.id) return;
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

  const advanceOnFinish = useEffectEvent(() => {
    if (!repeat && hydratedTrackRef.current === track.id) void skip(1);
  });

  useEffect(() => {
    if (status.didJustFinish) advanceOnFinish();
  }, [status.didJustFinish]);

  useAppBackHandler(expanded, closeSheet);
  useAppBackHandler(expanded && lyricsInline, () => setLyricsInline(false));

  const recoverPlayback = useEffectEvent(() => {
    if (hydratedTrackRef.current !== track.id) return;
    hydratedTrackRef.current = '';
    if (queueOfflineOnly || recoveryAttemptsRef.current >= 2) {
      showTopToast(queueOfflineOnly ? 'Cached audio could not be played' : 'Playback stopped. Tap play to retry.');
      return;
    }
    recoveryAttemptsRef.current += 1;
    if (playingLocalRef.current) bypassLocalRef.current = true;
    else if (activeVideoIdRef.current) reportPlaybackFailure(activeVideoIdRef.current, activeClientIdRef.current);
    resumePosRef.current = lastPosRef.current;
    const request = requestIdRef.current;
    const delay = playingLocalRef.current ? 0 : 500 * recoveryAttemptsRef.current;
    setBuffering(true);
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      if (request === requestIdRef.current) setReloadNonce(n => n + 1);
    }, delay);
  });

  useEffect(() => {
    if (status.error || status.playbackState === 'error' || status.playbackState === 'failed') {
      recoverPlayback();
    }
  }, [status.playbackState, status.error]);

  useImperativeHandle(ref, () => ({ togglePlay }));

  function togglePlay() {
    if (playing) {
      try {
        player.pause();
      } catch {
        return;
      }
      return;
    }
    const request = requestIdRef.current;
    const start = () => {
      if (request !== requestIdRef.current) return;
      const reloadFromLastPosition = () => {
        recoveryAttemptsRef.current = 0;
        if (activeVideoIdRef.current) invalidateStream(activeVideoIdRef.current);
        resumePosRef.current = lastPosRef.current;
        setReloadNonce(n => n + 1);
      };
      try {
        if (hydratedTrackRef.current !== track.id || !status.isLoaded || status.duration <= 0 || status.playbackState === 'failed' || status.error) {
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
    if (isSongDownloading(track.id)) return;
    void startSongDownload({
      id: track.id,
      videoId: track.videoId,
      title: track.title,
      artistName: track.artistName,
      artworkUrl: track.artworkUrl,
    });
  }

  async function skip(delta: 1 | -1) {
    const request = ++skipRequestRef.current;
    const active = trackRef.current;
    const index = queueRef.current.findIndex(item => item.id === active.id);
    if (index < 0) return;
    if (delta < 0 && index === 0) {
      if (hydratedTrackRef.current === active.id) {
        void player.seekTo(0).catch(() => undefined);
      }
      return;
    }
    if (delta > 0 && index + 1 === queueRef.current.length && queueLoadRef.current) {
      await queueLoadRef.current;
      if (request !== skipRequestRef.current || trackRef.current !== active) return;
    }
    const items = queueRef.current;
    const target = queueTarget(index, delta, items.length, shuffle, queueOfflineOnly);
    const next = items[target];
    if (next) onChangeTrack(next);
    else showTopToast(queueOfflineOnly ? 'End of offline songs' : 'No more songs in the queue');
  }

  const remoteSkip = useEffectEvent(skip);

  useEffect(() => {
    const subNext = player.addListener('remoteNext', () => {
      void remoteSkip(1);
    });
    const subPrev = player.addListener('remotePrevious', () => {
      void remoteSkip(-1);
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
          <View pointerEvents="none" renderToHardwareTextureAndroid style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
              contentFit="cover"
              blurRadius={36}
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
                <DownloadActionButton
                  trackId={track.id}
                  downloaded={downloaded}
                  palette={palette}
                  onPress={handleDownloadPress}
                />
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
