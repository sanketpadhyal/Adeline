import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const FALLBACK_COUNTRY = 'us';
const ROTATE_MS = 4500;
const VISIBLE_DEPTH = 4;

type ChartSong = {
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
};

type DeckSlide = {
  id: string;
  rank: number;
  title: string;
  artist: string;
  artworkUrl: string;
  backdropUrl: string;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function detectCountry(signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch('https://get.geojs.io/v1/ip/country.json', { signal });
    if (!res.ok) return FALLBACK_COUNTRY;
    const data: { country?: unknown } = await res.json();
    if (typeof data.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
      return data.country.toLowerCase();
    }
  } catch {
  }
  return FALLBACK_COUNTRY;
}

function PlayPill({ compact, onPress }: { compact: boolean; onPress?: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  function onPressIn() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.93,
        speed: 32,
        bounciness: 0,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 1,
        speed: 28,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }

  function onPressOut() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        speed: 20,
        bounciness: 6,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: false,
      }),
    ]).start();
  }

  const pillRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [999, 10],
  });

  return (
    <Animated.View
      style={[
        styles.playOuter,
        { borderRadius: pillRadius, transform: [{ scale }] },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Play track"
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: 'rgba(10, 10, 12, 0.16)', borderless: false, foreground: true }}
        style={[styles.playPill, compact && styles.compactPlayPill]}
      >
        <Ionicons name="play" size={compact ? 12 : 13} color="#0A0A0C" style={styles.playGlyph} />
        <Text style={[styles.playText, compact && styles.compactPlayText]}>Play</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function SoundtrackCard({
  compact = false,
  onPress,
}: {
  compact?: boolean;
  onPress?: () => void;
}) {
  const [slides, setSlides] = useState<DeckSlide[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const advance = useRef(new Animated.Value(0)).current;
  const animating = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectCountry(controller.signal);
        let res = await fetch(
          `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/25/songs.json`,
          { signal: controller.signal },
        );
        if (!res.ok && country !== FALLBACK_COUNTRY) {
          res = await fetch(
            `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/25/songs.json`,
            { signal: controller.signal },
          );
        }
        if (!res.ok) return;

        const json: { feed?: { results?: ChartSong[] } } = await res.json();
        const songs = (json.feed?.results ?? [])
          .filter(
            (song): song is { name: string; artistName: string; artworkUrl100: string } =>
              typeof song.name === 'string' &&
              typeof song.artistName === 'string' &&
              typeof song.artworkUrl100 === 'string',
          )
          .map((song, idx) => ({ ...song, rank: idx + 1 }));

        if (songs.length === 0 || controller.signal.aborted) return;

        const picked = shuffle(songs).slice(0, 10);
        const built: DeckSlide[] = picked.map((song, idx) => ({
          id: `${idx}-${song.name}`,
          rank: song.rank,
          title: song.name,
          artist: song.artistName,
          artworkUrl: song.artworkUrl100.replace('100x100bb', '400x400bb'),
          backdropUrl: song.artworkUrl100.replace('100x100bb', '160x160bb'),
        }));

        await Image.prefetch(
          [...new Set(built.flatMap(s => [s.artworkUrl, s.backdropUrl]))],
          'memory-disk',
        ).catch(() => undefined);

        if (!controller.signal.aborted) {
          setSlides(built);
          setActiveIndex(0);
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
  }, []);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => {
      if (animating.current) return;
      animating.current = true;
      Animated.timing(advance, {
        toValue: 1,
        duration: 560,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setActiveIndex(prev => (prev + 1) % slides.length);
          advance.setValue(0);
        }
        animating.current = false;
      });
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, [slides.length, advance]);

  if (slides.length === 0) return null;

  const cardHeight = compact ? 132 : 148;
  const coverSize = compact ? 100 : 114;
  const peekStep = compact ? 8 : 9;
  const stackPaddingTop = peekStep * (VISIBLE_DEPTH - 1);
  const layerIndices = Array.from({ length: VISIBLE_DEPTH }, (_, i) => i).reverse();

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <View style={[styles.deck, { height: cardHeight + stackPaddingTop }]}>
        {layerIndices.map(depth => {
          const slide = slides[(activeIndex + depth) % slides.length];
          const isFront = depth === 0;

          const baseY = stackPaddingTop - depth * peekStep;
          const nextY = stackPaddingTop - Math.max(0, depth - 1) * peekStep;

          const translateY = isFront
            ? advance.interpolate({
                inputRange: [0, 1],
                outputRange: [baseY, baseY + 26],
              })
            : advance.interpolate({
                inputRange: [0, 1],
                outputRange: [baseY, nextY],
              });

          const baseScale = 1 - depth * 0.036;
          const nextScale = 1 - Math.max(0, depth - 1) * 0.036;

          const cardScale = isFront
            ? advance.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0.94],
              })
            : advance.interpolate({
                inputRange: [0, 1],
                outputRange: [baseScale, nextScale],
              });

          const opacity = isFront
            ? advance.interpolate({
                inputRange: [0, 0.65, 1],
                outputRange: [1, 0.35, 0],
              })
            : depth === VISIBLE_DEPTH - 1
              ? advance.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.55, 0.78],
                })
              : 1;

          const tintShade =
            depth === 0
              ? 'rgba(14, 14, 16, 0.56)'
              : depth === 1
                ? 'rgba(24, 24, 28, 0.72)'
                : depth === 2
                  ? 'rgba(18, 18, 22, 0.80)'
                  : 'rgba(12, 12, 15, 0.86)';

          return (
            <Animated.View
              key={`${slide.id}-${depth}`}
              pointerEvents={isFront ? 'auto' : 'none'}
              style={[
                styles.card,
                compact && styles.compactCard,
                {
                  height: cardHeight,
                  opacity,
                  transform: [{ translateY }, { scale: cardScale }],
                  zIndex: VISIBLE_DEPTH - depth,
                },
              ]}
            >
              <Image
                source={{ uri: slide.backdropUrl }}
                contentFit="cover"
                blurRadius={18}
                style={StyleSheet.absoluteFill}
              />
              {isFront && (
                <BlurView
                  intensity={38}
                  tint="dark"
                  experimentalBlurMethod="dimezisBlurView"
                  style={StyleSheet.absoluteFill}
                />
              )}
              <LinearGradient
                colors={[tintShade, 'rgba(10, 10, 12, 0.74)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.row}>
                <View
                  style={[
                    styles.coverWrap,
                    { width: coverSize, height: coverSize },
                    compact && styles.compactCoverWrap,
                  ]}
                >
                  <Image
                    source={{ uri: slide.artworkUrl }}
                    contentFit="cover"
                    style={styles.cover}
                  />
                </View>

                <View style={styles.info}>
                  <View style={styles.metaTop}>
                    <Text style={[styles.eyebrow, compact && styles.compactEyebrow]}>
                      TOP #{slide.rank}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[styles.title, compact && styles.compactTitle]}
                    >
                      {slide.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.artist, compact && styles.compactArtist]}
                    >
                      {slide.artist}
                    </Text>
                  </View>

                  {isFront && (
                    <View style={styles.actions}>
                      <PlayPill compact={compact} onPress={onPress} />
                    </View>
                  )}
                </View>
              </View>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 18,
    marginHorizontal: 22,
  },
  compactWrap: {
    marginTop: 14,
    marginHorizontal: 16,
  },
  deck: {
    width: '100%',
    position: 'relative',
  },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#161618',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    justifyContent: 'center',
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  compactCard: {
    borderRadius: 18,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  coverWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#242426',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  compactCoverWrap: {
    borderRadius: 12,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  info: {
    flex: 1,
    height: '100%',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  metaTop: {
    gap: 3,
  },
  eyebrow: {
    color: 'rgba(255, 255, 255, 0.62)',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.0,
  },
  compactEyebrow: {
    fontSize: 9.5,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18.5,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.35,
  },
  compactTitle: {
    fontSize: 16.5,
    lineHeight: 20,
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 13.5,
    fontWeight: '400',
  },
  compactArtist: {
    fontSize: 12.5,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  playOuter: {
    overflow: 'hidden',
  },
  playPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 15,
    paddingVertical: 7,
  },
  compactPlayPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  playGlyph: {
    marginLeft: 1,
  },
  playText: {
    color: '#0A0A0C',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  compactPlayText: {
    fontSize: 12,
  },
});
