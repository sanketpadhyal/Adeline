import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { type ComponentRef, memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { getProxiedStreamUrl } from '../../modules/stream-proxy';
import { type ArtistDetails, fetchArtistDetails, fetchSongLyrics, type LyricsData } from '../youtube/playerExtras';
import { fetchUpNextQueue, searchYouTubeMusicSongs } from '../youtube/queue';
import { PlayerExtraSections } from './PlayerExtraSections';
import { FullLyricsModal, MoreOptionsModal, QueueModal } from './PlayerModals';
import {
  getCachedStream,
  invalidateStream,
  prefetchAudioStreams,
  reportPlaybackFailure,
  resolveAudioStream,
} from '../youtube/streamResolver';
import WavyProgressBar from './WavyProgressBar';

export type TrackItem = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  artworkUrl: string;
};

const M3_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const MINI_HEIGHT = 64;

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

function PlayerSheet({
  track,
  bottomInsetOffset,
  onChangeTrack,
}: {
  track: TrackItem;
  bottomInsetOffset: number;
  onChangeTrack: (next: TrackItem) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const player = useAudioPlayer(null, { updateInterval: 400 });
  const status = useAudioPlayerStatus(player);
  const expand = useRef(new Animated.Value(0)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;
  const isExpandedRef = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [liked, setLiked] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [fallbackDuration, setFallbackDuration] = useState(0);
  const [queue, setQueue] = useState<TrackItem[]>([track]);
  const [trackBarWidth, setTrackBarWidth] = useState(width - 44);
  const [scrubRatio, setScrubRatio] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [artistDetails, setArtistDetails] = useState<ArtistDetails | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const scrollOffsetRef = useRef(0);
  const fullScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackBarWidthRef = useRef(width - 44);
  const scrubRatioRef = useRef<number | null>(null);
  const scrubStartXRef = useRef(0);
  const durationRef = useRef(0);
  const trackRef = useRef(track);
  const statusRef = useRef(status);
  const queueRef = useRef<TrackItem[]>([track]);
  const requestIdRef = useRef(0);
  const resumePosRef = useRef(0);
  const lastPosRef = useRef(0);
  const activeClientIdRef = useRef<string | undefined>(undefined);
  const recoveryAttemptsRef = useRef(0);
  const prevTrackIdRef = useRef(track.id);
  const metaSyncedForTrackRef = useRef('');
  const playing = status.playing;
  const elapsed = status.currentTime ?? 0;
  const duration = status.duration > 0 ? status.duration : fallbackDuration;

  trackBarWidthRef.current = trackBarWidth;
  durationRef.current = duration;
  trackRef.current = track;
  statusRef.current = status;

  useEffect(() => {
    if (elapsed > 0) lastPosRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 340,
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
    setLiked(false);
    setDownloaded(false);
    setScrubRatio(null);
    scrubRatioRef.current = null;
    setLyrics(null);
    setArtistDetails(null);
    setShowStickyBar(false);
    scrollOffsetRef.current = 0;
    fullScrollRef.current?.scrollTo({ y: 0, animated: false });
    setFallbackDuration(0);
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
    const needsQueueFetch = currentQueue.length <= 1 || inQueueIdx < 0 || inQueueIdx >= currentQueue.length - 3;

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
        let targetVideoId = track.videoId;
        if (!targetVideoId) {
          const results = await searchYouTubeMusicSongs(`${track.title} ${track.artistName}`, controller.signal);
          targetVideoId = results[0]?.videoId;
        }
        if (!targetVideoId || controller.signal.aborted || reqId !== requestIdRef.current) {
          if (reqId === requestIdRef.current) setBuffering(false);
          return;
        }

        fetchUpNextQueue(targetVideoId, controller.signal)
          .then(({ queue: fetched, lyricsBrowseId }) => {
            if (controller.signal.aborted) return;
            if (needsQueueFetch && fetched.length > 0) {
              const mapped = fetched.map(s => ({
                id: s.id,
                videoId: s.videoId,
                title: s.name,
                artistName: s.artistName,
                artworkUrl: s.artworkUrl,
              }));
              setQueue(mapped);
              const nextIds = mapped
                .slice(1, 4)
                .map(item => item.videoId)
                .filter((id): id is string => Boolean(id));
              prefetchAudioStreams(nextIds);
            }
            if (lyricsBrowseId) {
              fetchSongLyrics(lyricsBrowseId, controller.signal)
                .then(l => {
                  if (!controller.signal.aborted && l) setLyrics(l);
                })
                .catch(() => undefined);
            }
          })
          .catch(() => undefined);

        fetchArtistDetails(track.artistName, controller.signal)
          .then(details => {
            if (!controller.signal.aborted && details) setArtistDetails(details);
          })
          .catch(() => undefined);

        const resolved = cachedImmediate ?? (await resolveAudioStream(targetVideoId, controller.signal));
        if (!resolved || controller.signal.aborted || reqId !== requestIdRef.current) {
          if (reqId === requestIdRef.current) setBuffering(false);
          return;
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
          );
          player.replace({ uri: playableUri });
        }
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
        player.play();
      } catch {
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
    const syncKey = `${track.id}:${liked ? 1 : 0}:${status.duration > 0 ? 1 : 0}`;
    if (status.isLoaded && status.duration > 0 && metaSyncedForTrackRef.current !== syncKey) {
      metaSyncedForTrackRef.current = syncKey;
      player.updateLockScreenMetadata({
        title: track.title,
        artist: track.artistName,
        artworkUrl: toHdArtworkUrl(track.artworkUrl),
        isLiked: liked,
      });
    }
  }, [status.isLoaded, status.duration, liked, track, player]);

  useEffect(() => {
    if (status.didJustFinish && !repeat) {
      skip(1);
    }
  }, [status.didJustFinish, repeat]);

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
      player.pause();
      return;
    }
    if (!status.isLoaded || status.duration <= 0) {
      if (track.videoId) invalidateStream(track.videoId);
      resumePosRef.current = lastPosRef.current;
      setReloadNonce(n => n + 1);
      return;
    }
    player.play();
  }

  function openSheet() {
    isExpandedRef.current = true;
    setExpanded(true);
    Animated.timing(expand, {
      toValue: 1,
      duration: 360,
      easing: M3_EASE,
      useNativeDriver: false,
    }).start();
  }

  function closeSheet() {
    Animated.timing(expand, {
      toValue: 0,
      duration: 300,
      easing: M3_EASE,
      useNativeDriver: false,
    }).start(() => {
      isExpandedRef.current = false;
      setExpanded(false);
    });
  }

  function skip(delta: number) {
    if (queue.length < 2) {
      player.seekTo(0).catch(() => undefined);
      return;
    }
    const idx = queue.findIndex(q => q.id === track.id || (track.videoId && q.videoId === track.videoId));
    const current = idx >= 0 ? idx : 0;
    const nextIdx = shuffle
      ? Math.floor(Math.random() * queue.length)
      : (current + delta + queue.length) % queue.length;
    onChangeTrack(queue[nextIdx]);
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
      setLiked(prev => !prev);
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
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (!isExpandedRef.current || scrollOffsetRef.current > 4) return false;
        return g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4;
      },
      onMoveShouldSetPanResponder: (_, g) => {
        if (Math.abs(g.dy) <= 10 || Math.abs(g.dy) <= Math.abs(g.dx) * 1.4) return false;
        if (isExpandedRef.current && scrollOffsetRef.current > 4) return false;
        if (isExpandedRef.current && g.dy < 0) return false;
        return true;
      },
      onPanResponderMove: (_, g) => {
        if (!isExpandedRef.current && g.dy < 0) {
          const p = Math.min(1, Math.max(0, -g.dy / (height * 0.5)));
          expand.setValue(p);
        } else if (isExpandedRef.current && g.dy > 0) {
          const p = Math.min(1, Math.max(0, 1 - g.dy / (height * 0.5)));
          expand.setValue(p);
        }
      },
      onPanResponderRelease: (_, g) => {
        if (!isExpandedRef.current) {
          if (g.dy < -60 || g.vy < -0.5) openSheet();
          else closeSheet();
        } else {
          if (g.dy > 64 || g.vy > 0.35) closeSheet();
          else openSheet();
        }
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
  const miniSide = 0;

  const sheetTop = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [height - miniBottom - MINI_HEIGHT, 0],
  });
  const sheetLeft = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [miniSide, 0],
  });
  const sheetRight = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [miniSide, 0],
  });
  const sheetBottom = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [miniBottom, 0],
  });
  const sheetRadius = expand.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0, 12, 0],
  });
  const sheetBg = expand.interpolate({
    inputRange: [0, 1],
    outputRange: ['#111114', '#0B0B0E'],
  });
  const miniOpacity = expand.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [1, 0, 0],
  });
  const fullOpacity = expand.interpolate({
    inputRange: [0, 0.22, 0.85, 1],
    outputRange: [0, 0, 1, 1],
  });
  const fullScale = expand.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  const enterTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [28, 0],
  });
  const enterScale = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
  });

  const artSize = Math.min(width - 44, height * 0.42);
  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 0;
  const isBusy = buffering || status.isBuffering;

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
        {...panResponder.panHandlers}
        style={[
          styles.sheet,
          {
            top: sheetTop,
            left: sheetLeft,
            right: sheetRight,
            bottom: sheetBottom,
            borderRadius: sheetRadius,
            backgroundColor: sheetBg,
          },
        ]}
      >
      <Animated.View
        pointerEvents={expanded ? 'none' : 'auto'}
        style={[styles.miniLayer, { opacity: miniOpacity }]}
      >
        <WavyProgressBar progress={progressRatio} playing={playing} />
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next track"
              onPress={() => skip(1)}
              android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: true }}
              style={styles.miniIconBtn}
            >
              <Ionicons name="play-skip-forward" size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause' : 'Play'}
              onPress={togglePlay}
              android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: true }}
              style={styles.miniIconBtn}
            >
              {isBusy ? (
                <M3LoadingIndicator size={24} color="#FFFFFF" />
              ) : (
                <Ionicons name={playing ? 'pause' : 'play'} size={24} color="#FFFFFF" />
              )}
            </Pressable>
          </View>
        </Pressable>
      </Animated.View>

      <Animated.View
        pointerEvents={expanded ? 'auto' : 'none'}
        style={[
          styles.fullLayer,
          {
            opacity: fullOpacity,
            transform: [{ scale: fullScale }],
          },
        ]}
      >
        {showStickyBar && (
          <View style={[styles.stickyBar, { paddingTop: insets.top + 6 }]}>
            <Image
              source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
              contentFit="cover"
              style={styles.stickyThumb}
            />
            <View style={styles.stickyMeta}>
              <Text numberOfLines={1} style={styles.stickyTitle}>{track.title}</Text>
              <Text numberOfLines={1} style={styles.stickyArtist}>{track.artistName}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLiked(prev => !prev)}
              style={styles.stickyIconBtn}
            >
              <Ionicons
                name={liked ? 'checkmark-circle' : 'heart-outline'}
                size={22}
                color={liked ? '#B8F22E' : '#FFFFFF'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={togglePlay}
              style={styles.stickyIconBtn}
            >
              <Ionicons name={playing ? 'pause' : 'play'} size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        )}

        <ScrollView
          ref={fullScrollRef}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          scrollEventThrottle={16}
          onScroll={e => {
            const y = e.nativeEvent.contentOffset.y;
            scrollOffsetRef.current = y;
            const threshold = height * 0.62;
            if (y > threshold && !showStickyBar) setShowStickyBar(true);
            else if (y <= threshold && showStickyBar) setShowStickyBar(false);
          }}
          contentContainerStyle={{
            paddingTop: insets.top + 10,
            paddingBottom: Math.max(insets.bottom, 20) + 18,
          }}
        >
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minimize player"
            onPress={closeSheet}
            android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
            style={styles.tonalCircle}
          >
            <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
          </Pressable>

          <View style={styles.titleActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share"
              onPress={handleShare}
              android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
              style={styles.tonalPillLeft}
            >
              <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={downloaded ? 'Downloaded' : 'Download song'}
              onPress={() => setDownloaded(prev => !prev)}
              android_ripple={{ color: 'rgba(184,242,46,0.2)', borderless: false, foreground: true }}
              style={styles.tonalPillMid}
            >
              <MaterialIcons
                name={downloaded ? 'download-done' : 'download'}
                size={20}
                color={downloaded ? '#B8F22E' : '#FFFFFF'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Like song"
              onPress={() => setLiked(prev => !prev)}
              android_ripple={{ color: 'rgba(184,242,46,0.2)', borderless: false, foreground: true }}
              style={styles.tonalPillRight}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={20}
                color={liked ? '#B8F22E' : '#FFFFFF'}
              />
            </Pressable>
          </View>
        </View>

        <View style={[styles.artContainer, { height: artSize + 36 }]}>
          <View style={[styles.fullArtWrap, { width: artSize, height: artSize }]}>
            <Image
              source={{ uri: toHdArtworkUrl(track.artworkUrl) }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={150}
              style={styles.image}
            />
          </View>
        </View>

        <View style={styles.infoBlock}>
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

          <View
            onLayout={e => setTrackBarWidth(e.nativeEvent.layout.width)}
            {...seekPanResponder.panHandlers}
            style={styles.progressTouch}
          >
            <WavyProgressBar progress={scrubRatio ?? progressRatio} playing={playing} />
            <View pointerEvents="none" style={[styles.progressThumb, { left: `${(scrubRatio ?? progressRatio) * 100}%` }]} />
          </View>

          <View style={styles.timeRow}>
            <Text style={styles.timeText}>
              {formatTime(scrubRatio !== null ? scrubRatio * duration : elapsed)}
            </Text>
            <Text style={styles.timeText}>{formatTime(duration)}</Text>
          </View>

          <View style={styles.controlsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous"
              onPress={() => skip(-1)}
              android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
              style={styles.skipBtn}
            >
              <Ionicons name="play-skip-back" size={24} color="#FFFFFF" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause' : 'Play'}
              onPress={togglePlay}
              android_ripple={{ color: 'rgba(10,10,10,0.18)', borderless: false, foreground: true }}
              style={styles.heroPlayBtn}
            >
              {isBusy ? (
                <M3LoadingIndicator size={24} color="#0A0A0A" />
              ) : (
                <Ionicons name={playing ? 'pause' : 'play'} size={24} color="#0A0A0A" />
              )}
              <Text style={styles.heroPlayLabel}>{isBusy ? 'Loading' : playing ? 'Pause' : 'Play'}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next"
              onPress={() => skip(1)}
              android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
              style={styles.skipBtn}
            >
              <Ionicons name="play-skip-forward" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.bottomBar}>
            <View style={styles.bottomGroup}>
              <Pressable onPress={() => setQueueOpen(true)} style={styles.bottomBtn}>
                <Ionicons name="list" size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => handleSleepTimer(sleepMinutes ? null : 30)}
                style={[styles.bottomBtn, Boolean(sleepMinutes) && styles.bottomBtnActive]}
              >
                <Ionicons name="moon-outline" size={19} color={sleepMinutes ? '#B8F22E' : '#FFFFFF'} />
              </Pressable>
              <Pressable
                onPress={() => setShuffle(prev => !prev)}
                style={[styles.bottomBtn, shuffle && styles.bottomBtnActive]}
              >
                <Ionicons name="shuffle" size={19} color={shuffle ? '#B8F22E' : '#FFFFFF'} />
              </Pressable>
              <Pressable onPress={() => setLyricsOpen(true)} style={styles.bottomBtn}>
                <Ionicons name="chatbox-ellipses-outline" size={19} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => setRepeat(prev => !prev)}
                style={[styles.bottomBtn, repeat && styles.bottomBtnActive]}
              >
                <Ionicons name="repeat" size={19} color={repeat ? '#B8F22E' : '#FFFFFF'} />
              </Pressable>
            </View>
            <Pressable onPress={() => setOptionsOpen(true)} style={styles.tonalCircle}>
              <Ionicons name="ellipsis-vertical" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          <PlayerExtraSections
            track={track}
            lyrics={lyrics}
            artist={artistDetails}
            queue={queue}
            elapsed={elapsed}
            onOpenLyrics={() => setLyricsOpen(true)}
            onSelectTrack={onChangeTrack}
          />
        </View>
        </ScrollView>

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
          onToggleLike={() => setLiked(prev => !prev)}
          onToggleDownload={() => setDownloaded(prev => !prev)}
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
          onSelectTrack={onChangeTrack}
        />
      </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    overflow: 'hidden',
    zIndex: 40,
    elevation: 28,
  },
  miniLayer: {
    ...StyleSheet.absoluteFill,
  },
  miniRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  miniArtWrap: {
    width: 44,
    height: 44,
    borderRadius: 4,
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
    gap: 8,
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
  artContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  stickyBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: '#121216',
    paddingHorizontal: 18,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  stickyThumb: {
    width: 38,
    height: 38,
    borderRadius: 6,
  },
  stickyMeta: {
    flex: 1,
    gap: 1,
  },
  stickyTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  stickyArtist: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  stickyIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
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
  progressTouch: {
    height: 36,
    justifyContent: 'center',
    position: 'relative',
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
    gap: 12,
    marginTop: 4,
  },
  skipBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroPlayBtn: {
    flex: 1,
    height: 62,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  heroPlayLabel: {
    color: '#0A0A0A',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
  },
  bottomGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bottomBtn: {
    width: 44,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bottomBtnActive: {
    backgroundColor: 'rgba(184, 242, 46, 0.14)',
  },
});

export default memo(PlayerSheet);
