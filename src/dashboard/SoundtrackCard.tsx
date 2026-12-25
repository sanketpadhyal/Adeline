import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { detectUserCountry } from './geo';
import { getPersistentCached, setPersistentCached } from '../cache/cacheKeeper';
import { getArtworkPalette, type ArtworkPalette } from '../../modules/m3-wavy-progress';
import type { FeedAlbum } from './newbieData';

const WAVE_BARS = 14;

function LiveWaveform({ color }: { color: string }) {
  const anims = useRef(
    Array.from({ length: WAVE_BARS }, (_, i) => new Animated.Value(0.25 + ((i * 37) % 60) / 100)),
  ).current;

  useEffect(() => {
    const loops = anims.map((anim, i) => {
      const low = 0.18 + ((i * 19) % 25) / 100;
      const high = 0.55 + ((i * 29) % 45) / 100;
      const dur = 320 + ((i * 73) % 340);
      return Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: high,
            duration: dur,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: low,
            duration: dur,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
    });
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [anims]);

  return (
    <View style={waveStyles.row} pointerEvents="none">
      {anims.map((anim, i) => (
        <Animated.View
          key={i}
          style={[
            waveStyles.bar,
            { backgroundColor: color, opacity: 0.72, transform: [{ scaleY: anim }] },
          ]}
        />
      ))}
    </View>
  );
}

const waveStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    height: 28,
  },
  bar: {
    width: 3,
    height: 26,
    borderRadius: 2,
  },
});

const FALLBACK_COUNTRY = 'us';
const ROTATE_MS = 9000;
const TRANSITION_MS = 1200;

type ChartAlbum = {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
  url?: string;
};

type SoundtrackSlide = {
  id: string;
  artworkUrl: string;
  artists: string;
  album: FeedAlbum;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function slideOpacity(progress: Animated.Value, index: number, total: number) {
  if (total <= 1) return 1;
  if (index === 0) {
    return progress.interpolate({
      inputRange: [0, 1, total - 1, total],
      outputRange: [1, 0, 0, 1],
      extrapolate: 'clamp',
    });
  }
  return progress.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
}

function slideScale(progress: Animated.Value, index: number, total: number) {
  if (total <= 1) return 1;
  if (index === 0) {
    return progress.interpolate({
      inputRange: [0, 1, total - 1, total],
      outputRange: [1, 1.04, 0.96, 1],
      extrapolate: 'clamp',
    });
  }
  return progress.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [0.96, 1, 1.04],
    extrapolate: 'clamp',
  });
}

function slideTextY(progress: Animated.Value, index: number, total: number) {
  if (total <= 1) return 0;
  if (index === 0) {
    return progress.interpolate({
      inputRange: [0, 1, total - 1, total],
      outputRange: [0, 8, -8, 0],
      extrapolate: 'clamp',
    });
  }
  return progress.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [-8, 0, 8],
    extrapolate: 'clamp',
  });
}

function slotOpacity(progress: Animated.Value, index: number, offset: number, total: number) {
  if (total <= 1) return 1;
  const target = (index - offset + total) % total;
  return slideOpacity(progress, target, total);
}

function SoundtrackCard({
  compact = false,
  progress: externalProgress,
  refreshKey = 0,
  onSlidesLoaded,
  onPress,
}: {
  compact?: boolean;
  progress?: Animated.Value;
  refreshKey?: number;
  onSlidesLoaded?: (artworkUrls: string[]) => void;
  onPress?: (album: FeedAlbum) => void;
}) {
  const [slides, setSlides] = useState<SoundtrackSlide[]>([]);
  const internalProgress = useRef(new Animated.Value(0)).current;
  const progress = externalProgress ?? internalProgress;
  const onSlidesLoadedRef = useRef(onSlidesLoaded);
  onSlidesLoadedRef.current = onSlidesLoaded;
  const currentStep = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        if (refreshKey === 0) {
          const cached = await getPersistentCached<SoundtrackSlide[]>('soundtrack-albums:v2');
          if (cached && cached.length > 0 && !controller.signal.aborted) {
            currentStep.current = 0;
            progress.setValue(0);
            setSlides(cached);
            onSlidesLoadedRef.current?.(cached.map(slide => slide.artworkUrl));
            return;
          }
        }
        const country = await detectUserCountry(controller.signal);
        const fetchAlbums = async (target: string, limit: number) => {
          let res = await fetch(
            `https://rss.marketingtools.apple.com/api/v2/${target}/music/most-played/${limit}/albums.json`,
            { signal: controller.signal },
          );
          if (!res.ok && target !== FALLBACK_COUNTRY) {
            res = await fetch(
              `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/${limit}/albums.json`,
              { signal: controller.signal },
            );
          }
          if (!res.ok) return [] as ChartAlbum[];
          const json: { feed?: { results?: ChartAlbum[] } } = await res.json();
          return json.feed?.results ?? [];
        };

        const albumFeed = await fetchAlbums(country, 50);

        const seenArt = new Set<string>();
        const uniqueEntries: { artworkUrl: string; artist: string; album: FeedAlbum }[] = [];

        for (const item of shuffle(albumFeed)) {
          if (typeof item.name !== 'string' || typeof item.artistName !== 'string' || typeof item.artworkUrl100 !== 'string') continue;
          const artist = item.artistName.split(',')[0].split('&')[0].trim();
          const art = item.artworkUrl100.replace('100x100bb', '400x400bb');
          if (!artist || seenArt.has(art)) continue;
          seenArt.add(art);
          const id = item.id ?? `${artist}-${item.name}`;
          uniqueEntries.push({
            artworkUrl: art,
            artist,
            album: {
              id: `soundtrack-${id}`,
              title: item.name,
              artistName: item.artistName,
              kindLabel: 'Album',
              artworkUrl: art,
              externalUrl: item.url,
            },
          });
        }

        if (uniqueEntries.length === 0 || controller.signal.aborted) return;

        const slideCount = Math.min(6, uniqueEntries.length);
        const built: SoundtrackSlide[] = [];
        for (let i = 0; i < slideCount; i += 1) {
          const lead = uniqueEntries[i];
          const names: string[] = [lead.artist];
          for (let step = 1; step < uniqueEntries.length && names.length < 3; step += 1) {
            const candidate = uniqueEntries[(i * 3 + step) % uniqueEntries.length].artist;
            if (!names.includes(candidate)) {
              names.push(candidate);
            }
          }
          const formatted =
            names.length >= 3
              ? `${names[0]}, ${names[1]} and ${names[2]}`
              : names.join(', ');
          built.push({
            id: `${i}-${lead.artist}`,
            artworkUrl: lead.artworkUrl,
            artists: formatted,
            album: lead.album,
          });
        }

        await Image.prefetch(
          [...new Set(built.map(s => s.artworkUrl))],
          'memory-disk',
        ).catch(() => undefined);

        if (!controller.signal.aborted) {
          currentStep.current = 0;
          progress.setValue(0);
          setSlides(built);
          void setPersistentCached('soundtrack-albums:v2', built);
          onSlidesLoadedRef.current?.(built.map(s => s.artworkUrl));
        }
      } catch {
      } finally {
        clearTimeout(timeout);
      }
    }

    void load();
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [progress, refreshKey]);

  useEffect(() => {
    const count = slides.length;
    if (count < 2) return;

    const timer = setInterval(() => {
      const next = currentStep.current + 1;
      Animated.timing(progress, {
        toValue: next,
        duration: TRANSITION_MS,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        if (next >= count) {
          currentStep.current = 0;
          progress.setValue(0);
        } else {
          currentStep.current = next;
        }
      });
    }, ROTATE_MS);

    return () => {
      clearInterval(timer);
      progress.stopAnimation();
    };
  }, [slides.length, progress]);

  const total = slides.length;
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [palette, setPalette] = useState<ArtworkPalette>({
    accent: '#FFFFFF',
    onAccent: '#0D0D0F',
    tonal: 'rgba(255, 255, 255, 0.14)',
  });
  const playPress = useRef(new Animated.Value(0)).current;
  const activeSlide = total > 0 ? slides[selectedIdx % total] : null;

  useEffect(() => {
    if (!activeSlide?.artworkUrl) return;
    let alive = true;
    getArtworkPalette(activeSlide.artworkUrl)
      .then(p => {
        if (alive) setPalette(p);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [activeSlide?.artworkUrl]);

  const cycleMix = (dir: 1 | -1) => {
    if (total <= 1) return;
    setSelectedIdx(prev => (prev + dir + total) % total);
  };

  const animatePlayBtn = (toValue: number) => {
    Animated.spring(playPress, {
      toValue,
      damping: 16,
      stiffness: 280,
      mass: 0.65,
      useNativeDriver: false,
    }).start();
  };

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <Pressable
        onPress={() => cycleMix(1)}
        style={{
          height: compact ? 148 : 164,
          borderRadius: 28,
          overflow: 'hidden',
          backgroundColor: '#141418',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.12)',
        }}
      >
        {activeSlide && (
          <Image
            source={{ uri: activeSlide.artworkUrl }}
            contentFit="cover"
            cachePolicy="memory-disk"
            blurRadius={32}
            transition={220}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(10, 10, 14, 0.42)', 'rgba(10, 10, 14, 0.72)', 'rgba(10, 10, 14, 0.9)']}
          locations={[0, 0.52, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {activeSlide && (
              <Image
                source={{ uri: activeSlide.artworkUrl }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={180}
                style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: '#202024' }}
              />
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={[styles.title, compact && styles.compactTitle, { fontSize: compact ? 19 : 21 }]}>
                My <Text style={styles.titleBold}>Soundtrack</Text>
              </Text>
              <Text numberOfLines={1} style={[styles.subtitle, compact && styles.compactSubtitle]}>
                {activeSlide ? activeSlide.artists : 'Picked fresh for you'}
              </Text>
            </View>
            {total > 1 && (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous mix"
                  onPress={() => cycleMix(-1)}
                  hitSlop={8}
                  style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next mix"
                  onPress={() => cycleMix(1)}
                  hitSlop={8}
                  style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <LiveWaveform color={palette.accent} />
              {total > 1 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {slides.slice(0, 6).map((s, idx) => (
                    <View
                      key={s.id}
                      style={{
                        width: idx === selectedIdx % total ? 16 : 5,
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: idx === selectedIdx % total ? palette.accent : 'rgba(255,255,255,0.28)',
                      }}
                    />
                  ))}
                </View>
              )}
            </View>

            <Animated.View
              style={{
                width: 52,
                height: 52,
                backgroundColor: palette.accent,
                overflow: 'hidden',
                borderRadius: playPress.interpolate({ inputRange: [0, 1], outputRange: [26, 15] }),
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Play mix"
                onPress={() => {
                  if (activeSlide) onPress?.(activeSlide.album);
                }}
                onPressIn={() => animatePlayBtn(1)}
                onPressOut={() => animatePlayBtn(0)}
                android_ripple={{ color: 'rgba(0,0,0,0.16)', borderless: false, foreground: true }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="play" size={24} color={palette.onAccent} style={styles.playGlyph} />
              </Pressable>
            </Animated.View>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 16,
    marginHorizontal: 14,
  },
  compactWrap: {
    marginTop: 12,
    marginHorizontal: 12,
  },
  stackOuter: {
    paddingTop: 22,
    position: 'relative',
  },
  compactStackOuter: {
    paddingTop: 18,
  },
  backCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#18181B',
    shadowColor: '#000',
    shadowOpacity: 0.40,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  backScrimFar: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(14, 14, 18, 0.56)',
  },
  backScrimMid: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(14, 14, 18, 0.34)',
  },
  backCardFar: {
    top: 0,
    transform: [{ scaleX: 0.88 }],
    elevation: 4,
  },
  compactBackCardFar: {
    borderRadius: 20,
    transform: [{ scaleX: 0.89 }],
  },
  backCardMid: {
    top: 11,
    transform: [{ scaleX: 0.94 }],
    elevation: 8,
  },
  compactBackCardMid: {
    top: 9,
    borderRadius: 20,
    transform: [{ scaleX: 0.945 }],
  },
  card: {
    height: 206,
    borderRadius: 22,
    backgroundColor: '#141416',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    elevation: 18,
    shadowColor: '#000',
    shadowOpacity: 0.62,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
  },
  compactCard: {
    height: 182,
    borderRadius: 18,
  },
  artWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    aspectRatio: 1,
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  content: {
    width: '66%',
    paddingLeft: 20,
    paddingRight: 8,
    paddingBottom: 24,
    gap: 7,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '300',
    letterSpacing: -0.7,
    lineHeight: 28,
  },
  titleBold: {
    fontWeight: '800',
  },
  compactTitle: {
    fontSize: 21,
    lineHeight: 25,
  },
  subtitleSlot: {
    position: 'relative',
    minHeight: 34,
  },
  subtitle: {
    color: '#9A9AA4',
    fontSize: 12.5,
    lineHeight: 17,
  },
  subtitleOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  artistNames: {
    color: '#E4E4E9',
    fontWeight: '500',
  },
  compactSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  playWrap: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  compactPlayWrap: {
    right: 14,
    bottom: 14,
    borderRadius: 16,
  },
  playButton: {
    width: 48,
    height: 48,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  compactPlayButton: {
    width: 44,
    height: 44,
  },
  playGlyph: {
    marginLeft: 2,
  },
});

export default memo(SoundtrackCard);
