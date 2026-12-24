import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const FALLBACK_COUNTRY = 'us';
const ROTATE_MS = 5000;

type ChartSong = {
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
};

type SoundtrackSlide = {
  artworkUrl: string;
  artists: string[];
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

export default function SoundtrackCard({
  compact = false,
  onPress,
}: {
  compact?: boolean;
  onPress?: () => void;
}) {
  const [slides, setSlides] = useState<SoundtrackSlide[]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;
  const swap = useRef(new Animated.Value(0)).current;
  const swapping = useRef(false);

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

        const picked = shuffle(songs);
        const built: SoundtrackSlide[] = picked.slice(0, 10).map((lead, idx) => {
          const artists: string[] = [];
          for (let offset = 0; offset < picked.length && artists.length < 3; offset += 1) {
            const candidate = picked[(idx + offset) % picked.length];
            const clean = candidate.artistName.split(',')[0].split('&')[0].trim();
            if (clean && !artists.includes(clean)) {
              artists.push(clean);
            }
          }
          return {
            artworkUrl: lead.artworkUrl100.replace('100x100bb', '600x600bb'),
            artists,
          };
        });

        await Image.prefetch(
          [...new Set(built.map(s => s.artworkUrl))],
          'memory-disk',
        ).catch(() => undefined);

        if (!controller.signal.aborted) {
          setSlides(built);
          setSlideIndex(0);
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

  useLayoutEffect(() => {
    swap.setValue(0);
  }, [slideIndex, swap]);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => {
      if (swapping.current) return;
      swapping.current = true;
      Animated.timing(swap, {
        toValue: 1,
        duration: 580,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setSlideIndex(prev => (prev + 1) % slides.length);
        }
        swapping.current = false;
      });
    }, ROTATE_MS);
    return () => {
      clearInterval(timer);
      swap.stopAnimation();
      swapping.current = false;
    };
  }, [slides.length, swap]);

  const data = slides[slideIndex] ?? null;
  const nextData = slides.length > 1 ? slides[(slideIndex + 1) % slides.length] : null;
  const farData = slides.length > 2 ? slides[(slideIndex + 2) % slides.length] : nextData;
  const afterFarData = slides.length > 3 ? slides[(slideIndex + 3) % slides.length] : farData;

  const currentArtOpacity = swap.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const nextArtOpacity = swap.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });
  const currentTextOpacity = swap.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 0, 0],
  });
  const currentTextY = swap.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 8],
  });
  const nextTextOpacity = swap.interpolate({
    inputRange: [0, 0.38, 1],
    outputRange: [0, 0, 1],
  });
  const nextTextY = swap.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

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
    outputRange: compact ? [16, 24] : [18, 28],
  });

  const formatArtists = (slide: SoundtrackSlide | null) =>
    slide && slide.artists.length > 0
      ? slide.artists.length >= 3
        ? `${slide.artists[0]}, ${slide.artists[1]} and ${slide.artists[2]}`
        : slide.artists.join(', ')
      : null;

  const currentArtists = formatArtists(data);
  const nextArtists = formatArtists(nextData);

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <View style={[styles.stackOuter, compact && styles.compactStackOuter]}>
        <View
          pointerEvents="none"
          style={[styles.backCard, styles.backCardFar, compact && styles.compactBackCardFar]}
        >
          {farData?.artworkUrl && (
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: currentArtOpacity }]}>
              <Image
                source={{ uri: farData.artworkUrl }}
                contentFit="cover"
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          {afterFarData?.artworkUrl && (
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: nextArtOpacity }]}>
              <Image
                source={{ uri: afterFarData.artworkUrl }}
                contentFit="cover"
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          <View style={styles.backScrimFar} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.backCard, styles.backCardMid, compact && styles.compactBackCardMid]}
        >
          {nextData?.artworkUrl && (
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: currentArtOpacity }]}>
              <Image
                source={{ uri: nextData.artworkUrl }}
                contentFit="cover"
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          {farData?.artworkUrl && (
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: nextArtOpacity }]}>
              <Image
                source={{ uri: farData.artworkUrl }}
                contentFit="cover"
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          <View style={styles.backScrimMid} />
        </View>
        <View style={[styles.card, compact && styles.compactCard]}>
          {data?.artworkUrl && (
            <Animated.View
              style={[styles.artWrap, { opacity: currentArtOpacity }]}
              pointerEvents="none"
            >
              <Image
                source={{ uri: data.artworkUrl }}
                contentFit="contain"
                contentPosition="right"
                transition={0}
                style={styles.artwork}
              />
            </Animated.View>
          )}
          {nextData?.artworkUrl && (
            <Animated.View
              style={[styles.artWrap, { opacity: nextArtOpacity }]}
              pointerEvents="none"
            >
              <Image
                source={{ uri: nextData.artworkUrl }}
                contentFit="contain"
                contentPosition="right"
                transition={0}
                style={styles.artwork}
              />
            </Animated.View>
          )}

          <LinearGradient
            pointerEvents="none"
            colors={['#141416', '#141416', 'rgba(20, 20, 22, 0.85)', 'rgba(20, 20, 22, 0.16)', 'rgba(20, 20, 22, 0)']}
            locations={[0, 0.36, 0.52, 0.72, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />

          <LinearGradient
            pointerEvents="none"
            colors={['rgba(20, 20, 22, 0)', 'rgba(20, 20, 22, 0.42)']}
            start={{ x: 0.5, y: 0.58 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.content}>
            <Text numberOfLines={1} style={[styles.title, compact && styles.compactTitle]}>
              My <Text style={styles.titleBold}>Soundtrack</Text>
            </Text>
            <View style={styles.subtitleSlot}>
              <Animated.Text
                numberOfLines={2}
                style={[
                  styles.subtitle,
                  compact && styles.compactSubtitle,
                  { opacity: currentTextOpacity, transform: [{ translateY: currentTextY }] },
                ]}
              >
                {currentArtists ? (
                  <>
                    {'Starting with '}
                    <Text style={styles.artistNames}>{currentArtists}</Text>
                  </>
                ) : (
                  'Picked fresh for you'
                )}
              </Animated.Text>
              {nextArtists && (
                <Animated.Text
                  numberOfLines={2}
                  style={[
                    styles.subtitle,
                    styles.subtitleOverlay,
                    compact && styles.compactSubtitle,
                    { opacity: nextTextOpacity, transform: [{ translateY: nextTextY }] },
                  ]}
                >
                  {'Starting with '}
                  <Text style={styles.artistNames}>{nextArtists}</Text>
                </Animated.Text>
              )}
            </View>
          </View>

        <Animated.View
          style={[
            styles.playWrap,
            compact && styles.compactPlayWrap,
            { borderRadius: fabRadius, transform: [{ scale }] },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play My Soundtrack"
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            android_ripple={{ color: 'rgba(13, 13, 15, 0.22)', borderless: false, foreground: true }}
            style={[styles.playButton, compact && styles.compactPlayButton]}
          >
            <Ionicons
              name="play"
              size={compact ? 22 : 25}
              color="#0D0D0F"
              style={styles.playGlyph}
            />
          </Pressable>
        </Animated.View>
        </View>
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
  stackOuter: {
    paddingTop: 16,
    position: 'relative',
  },
  compactStackOuter: {
    paddingTop: 14,
  },
  backCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#18181B',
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
    borderColor: 'rgba(255, 255, 255, 0.14)',
    transform: [{ scaleX: 0.88 }],
  },
  compactBackCardFar: {
    borderRadius: 20,
    transform: [{ scaleX: 0.89 }],
  },
  backCardMid: {
    top: 8,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    transform: [{ scaleX: 0.94 }],
  },
  compactBackCardMid: {
    top: 7,
    borderRadius: 20,
    transform: [{ scaleX: 0.945 }],
  },
  rippleWrap: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  compactRippleWrap: {
    borderRadius: 20,
  },
  cardHovered: {
    opacity: 0.94,
  },
  card: {
    height: 222,
    borderRadius: 24,
    backgroundColor: '#141416',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  compactCard: {
    height: 190,
    borderRadius: 20,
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
    fontSize: 28,
    fontWeight: '300',
    letterSpacing: -0.9,
    lineHeight: 33,
  },
  titleBold: {
    fontWeight: '800',
  },
  compactTitle: {
    fontSize: 24,
    lineHeight: 28,
  },
  subtitleSlot: {
    position: 'relative',
    minHeight: 38,
  },
  subtitle: {
    color: '#9A9AA4',
    fontSize: 13.5,
    lineHeight: 19,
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
    marginTop: 2,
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
    width: 56,
    height: 56,
    backgroundColor: '#B8F22E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  compactPlayButton: {
    width: 48,
    height: 48,
  },
  playGlyph: {
    marginLeft: 2,
  },
});
