import Ionicons from '@expo/vector-icons/Ionicons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { getProxiedStreamUrl } from '../../modules/stream-proxy';
import { fetchUpNextQueue, searchYouTubeMusicSongs } from '../youtube/queue';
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
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [mode, setMode] = useState<'audio' | 'video'>('audio');
  const [fallbackDuration, setFallbackDuration] = useState(0);
  const [queue, setQueue] = useState<TrackItem[]>([track]);
  const [trackBarWidth, setTrackBarWidth] = useState(width - 44);
  const [reloadNonce, setReloadNonce] = useState(0);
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

        if (needsQueueFetch) {
          fetchUpNextQueue(targetVideoId, controller.signal)
            .then(({ queue: fetched }) => {
              if (!controller.signal.aborted && fetched.length > 0) {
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
            })
            .catch(() => undefined);
        }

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

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4,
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
          if (g.dy > 80 || g.vy > 0.5) closeSheet();
          else openSheet();
        }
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
            paddingTop: insets.top + 10,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            transform: [{ scale: fullScale }],
          },
        ]}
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

          <View style={styles.modeSwitch}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Audio mode"
              onPress={() => setMode('audio')}
              style={[styles.modeBtn, mode === 'audio' && styles.modeBtnActive]}
            >
              <Ionicons name="headset" size={18} color={mode === 'audio' ? '#0A0A0A' : '#FFFFFF'} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Video mode"
              onPress={() => setMode('video')}
              style={[styles.modeBtn, mode === 'video' && styles.modeBtnActive]}
            >
              <Ionicons name="videocam-outline" size={18} color={mode === 'video' ? '#0A0A0A' : '#FFFFFF'} />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cast"
            android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
            style={styles.tonalCircle}
          >
            <Ionicons name="tv-outline" size={19} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.artContainer}>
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
            <View style={styles.titleActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share"
                android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                style={styles.tonalPillLeft}
              >
                <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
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

          <Pressable
            onLayout={e => setTrackBarWidth(e.nativeEvent.layout.width)}
            onPress={e => {
              if (trackBarWidth <= 0 || duration <= 0) return;
              const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackBarWidth));
              const target = ratio * duration;
              lastPosRef.current = target;
              if (!status.isLoaded || status.duration <= 0) {
                if (track.videoId) invalidateStream(track.videoId);
                resumePosRef.current = target;
                setReloadNonce(n => n + 1);
                return;
              }
              player.seekTo(target).catch(() => undefined);
            }}
            style={styles.progressTouch}
          >
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
            </View>
            <View style={[styles.progressThumb, { left: `${progressRatio * 100}%` }]} />
          </Pressable>

          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatTime(elapsed)}</Text>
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
              <Pressable style={styles.bottomBtn}>
                <Ionicons name="list" size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable style={styles.bottomBtn}>
                <Ionicons name="moon-outline" size={19} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => setShuffle(prev => !prev)}
                style={[styles.bottomBtn, shuffle && styles.bottomBtnActive]}
              >
                <Ionicons name="shuffle" size={19} color={shuffle ? '#B8F22E' : '#FFFFFF'} />
              </Pressable>
              <Pressable style={styles.bottomBtn}>
                <Ionicons name="chatbox-ellipses-outline" size={19} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => setRepeat(prev => !prev)}
                style={[styles.bottomBtn, repeat && styles.bottomBtnActive]}
              >
                <Ionicons name="repeat" size={19} color={repeat ? '#B8F22E' : '#FFFFFF'} />
              </Pressable>
            </View>
            <Pressable style={styles.tonalCircle}>
              <Ionicons name="ellipsis-vertical" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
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
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    padding: 3,
    gap: 2,
  },
  modeBtn: {
    width: 44,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  artContainer: {
    flex: 1,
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
    height: 28,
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
