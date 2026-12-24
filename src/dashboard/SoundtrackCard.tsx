import Ionicons from '@expo/vector-icons/Ionicons';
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

const CARD_THEMES: readonly [string, string][] = [
  ['#0F5132', '#062618'],
  ['#7F1D1D', '#350B0B'],
  ['#C2410C', '#4A1806'],
  ['#B45309', '#421E04'],
  ['#1E3A8A', '#0B1739'],
  ['#581C87', '#230A38'],
  ['#0F766E', '#06322E'],
];

type ChartSong = {
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
};

type DeckSlide = {
  id: string;
  title: string;
  artists: string;
  artworkUrl: string;
  colors: readonly [string, string];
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

function PlayFab({ compact, onPress }: { compact: boolean; onPress?: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  function onPressIn() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.92,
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
        bounciness: 7,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 0,
        speed: 18,
        bounciness: 6,
        useNativeDriver: false,
      }),
    ]).start();
  }

  const fabRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: compact ? [14, 21] : [16, 24],
  });

  return (
    <Animated.View
      style={[
        styles.playWrap,
        compact && styles.compactPlayWrap,
        { borderRadius: fabRadius, transform: [{ scale }] },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Play track"
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: 'rgba(10, 10, 12, 0.22)', borderless: false, foreground: true }}
        style={[styles.playButton, compact && styles.compactPlayButton]}
      >
        <Ionicons
          name="play"
          size={compact ? 18 : 21}
          color="#0A0A0C"
          style={styles.playGlyph}
        />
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
        const songs = (json.feed?.results ?? []).filter(
          (song): song is { name: string; artistName: string; artworkUrl100: string } =>
            typeof song.name === 'string' &&
            typeof song.artistName === 'string' &&
            typeof song.artworkUrl100 === 'string',
        );
        if (songs.length === 0 || controller.signal.aborted) return;

        const picked = shuffle(songs).slice(0, 10);
        const built: DeckSlide[] = picked.map((song, idx) => ({
          id: `${idx}-${song.name}`,
          title: song.name,
          artists: song.artistName,
          artworkUrl: song.artworkUrl100.replace('100x100bb', '600x600bb'),
          colors: CARD_THEMES[idx % CARD_THEMES.length],
        }));

        await Image.prefetch(
          [...new Set(built.map(s => s.artworkUrl))],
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
        duration: 520,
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

  const cardHeight = compact ? 168 : 196;
  const peekStep = compact ? 10 : 11;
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
                outputRange: [baseY, baseY + 34],
              })
            : advance.interpolate({
                inputRange: [0, 1],
                outputRange: [baseY, nextY],
              });

          const baseScale = 1 - depth * 0.042;
          const nextScale = 1 - Math.max(0, depth - 1) * 0.042;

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
                inputRange: [0, 0.72, 1],
                outputRange: [1, 0.35, 0],
              })
            : depth === VISIBLE_DEPTH - 1
              ? advance.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1],
                })
              : 1;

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
              <LinearGradient
                colors={[slide.colors[0], slide.colors[1]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.artWrap} pointerEvents="none">
                <Image
                  source={{ uri: slide.artworkUrl }}
                  contentFit="cover"
                  style={styles.artwork}
                />
                <LinearGradient
                  colors={[slide.colors[0], `${slide.colors[0]}CC`, `${slide.colors[0]}00`]}
                  locations={[0, 0.28, 1]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
                <LinearGradient
                  colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.48)']}
                  start={{ x: 0.5, y: 0.45 }}
                  end={{ x: 0.5, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              </View>

              <View style={styles.topRow}>
                <Text style={[styles.eyebrow, compact && styles.compactEyebrow]}>
                  My <Text style={styles.eyebrowBold}>Soundtrack</Text>
                </Text>
                <Image
                  source={require('../../assets/icon.png')}
                  style={[styles.brandBadge, compact && styles.compactBrandBadge]}
                />
              </View>

              <View style={styles.bottomRow}>
                <View style={styles.meta}>
                  <Text
                    numberOfLines={1}
                    style={[styles.title, compact && styles.compactTitle]}
                  >
                    {slide.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.subtitle, compact && styles.compactSubtitle]}
                  >
                    {slide.artists}
                  </Text>
                </View>
                {isFront && <PlayFab compact={compact} onPress={onPress} />}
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
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    shadowColor: '#000',
    shadowOpacity: 0.42,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  compactCard: {
    borderRadius: 14,
    padding: 14,
  },
  artWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '62%',
  },
  artwork: {
    width: '100%',
    height: '100%',
    opacity: 0.92,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 15,
    fontWeight: '300',
    letterSpacing: -0.3,
  },
  eyebrowBold: {
    fontWeight: '800',
  },
  compactEyebrow: {
    fontSize: 13.5,
  },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
  },
  compactBrandBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  meta: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  compactTitle: {
    fontSize: 19,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 13.5,
    fontWeight: '500',
  },
  compactSubtitle: {
    fontSize: 12.5,
  },
  playWrap: {
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  compactPlayWrap: {},
  playButton: {
    width: 48,
    height: 48,
    backgroundColor: '#B8F22E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  compactPlayButton: {
    width: 42,
    height: 42,
  },
  playGlyph: {
    marginLeft: 2,
  },
});
