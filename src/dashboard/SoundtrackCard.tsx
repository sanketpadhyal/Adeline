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
const ROTATE_MS = 4800;
const TRANSITION_MS = 880;

type ChartSong = {
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
};

type SoundtrackSlide = {
  id: string;
  artworkUrl: string;
  artists: string;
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

export default function SoundtrackCard({
  compact = false,
  progress: externalProgress,
  onSlidesLoaded,
  onPress,
}: {
  compact?: boolean;
  progress?: Animated.Value;
  onSlidesLoaded?: (artworkUrls: string[]) => void;
  onPress?: () => void;
}) {
  const [slides, setSlides] = useState<SoundtrackSlide[]>([]);
  const internalProgress = useRef(new Animated.Value(0)).current;
  const progress = externalProgress ?? internalProgress;
  const onSlidesLoadedRef = useRef(onSlidesLoaded);
  onSlidesLoadedRef.current = onSlidesLoaded;
  const currentStep = useRef(0);
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectCountry(controller.signal);
        const fetchFeed = async (target: string, kind: 'songs' | 'albums', limit: number) => {
          let res = await fetch(
            `https://rss.marketingtools.apple.com/api/v2/${target}/music/most-played/${limit}/${kind}.json`,
            { signal: controller.signal },
          );
          if (!res.ok && target !== FALLBACK_COUNTRY) {
            res = await fetch(
              `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/${limit}/${kind}.json`,
              { signal: controller.signal },
            );
          }
          if (!res.ok) return [] as ChartSong[];
          const json: { feed?: { results?: ChartSong[] } } = await res.json();
          return json.feed?.results ?? [];
        };

        const [songFeed, albumFeed] = await Promise.all([
          fetchFeed(country, 'songs', 50),
          fetchFeed(country, 'albums', 25),
        ]);

        const seenArt = new Set<string>();
        const seenLead = new Set<string>();
        const uniqueEntries: { artworkUrl: string; artist: string }[] = [];

        for (const item of shuffle([...songFeed, ...albumFeed])) {
          if (typeof item.artistName !== 'string' || typeof item.artworkUrl100 !== 'string') continue;
          const artist = item.artistName.split(',')[0].split('&')[0].trim();
          const art = item.artworkUrl100.replace('100x100bb', '600x600bb');
          const artistKey = artist.toLowerCase();
          if (!artist || seenArt.has(art) || seenLead.has(artistKey)) continue;
          seenArt.add(art);
          seenLead.add(artistKey);
          uniqueEntries.push({ artworkUrl: art, artist });
        }

        if (uniqueEntries.length === 0 || controller.signal.aborted) return;

        const slideCount = Math.min(10, uniqueEntries.length);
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
  }, [progress]);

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

  const total = slides.length;

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <View style={[styles.stackOuter, compact && styles.compactStackOuter]}>
        <View pointerEvents="none" style={[styles.ambientGlow, compact && styles.compactAmbientGlow]}>
          {slides.map((slide, idx) => (
            <Animated.View
              key={`glow-${slide.id}`}
              style={[StyleSheet.absoluteFill, { opacity: slideOpacity(progress, idx, total) }]}
            >
              <Image
                source={{ uri: slide.artworkUrl }}
                contentFit="cover"
                blurRadius={55}
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ))}
        </View>

        <View
          pointerEvents="none"
          style={[styles.backCard, styles.backCardFar, compact && styles.compactBackCardFar]}
        >
          {slides.map((slide, idx) => (
            <Animated.View
              key={`far-${slide.id}`}
              style={[StyleSheet.absoluteFill, { opacity: slotOpacity(progress, idx, 2, total) }]}
            >
              <Image
                source={{ uri: slide.artworkUrl }}
                contentFit="cover"
                blurRadius={4}
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ))}
          <View style={styles.backScrimFar} />
        </View>

        <View
          pointerEvents="none"
          style={[styles.backCard, styles.backCardMid, compact && styles.compactBackCardMid]}
        >
          {slides.map((slide, idx) => (
            <Animated.View
              key={`mid-${slide.id}`}
              style={[StyleSheet.absoluteFill, { opacity: slotOpacity(progress, idx, 1, total) }]}
            >
              <Image
                source={{ uri: slide.artworkUrl }}
                contentFit="cover"
                blurRadius={2}
                transition={0}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ))}
          <View style={styles.backScrimMid} />
        </View>

        <View style={[styles.card, compact && styles.compactCard]}>
          <View style={styles.artWrap} pointerEvents="none">
            {slides.map((slide, idx) => (
              <Animated.View
                key={`front-${slide.id}`}
                style={[
                  StyleSheet.absoluteFill,
                  {
                    opacity: slideOpacity(progress, idx, total),
                    transform: [{ scale: slideScale(progress, idx, total) }],
                  },
                ]}
              >
                <Image
                  source={{ uri: slide.artworkUrl }}
                  contentFit="contain"
                  contentPosition="right"
                  transition={0}
                  style={styles.artwork}
                />
              </Animated.View>
            ))}
          </View>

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

          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 255, 255, 0.16)', 'rgba(255, 255, 255, 0)']}
            style={styles.topGlassRim}
          />

          <View style={styles.content}>
            <Text numberOfLines={1} style={[styles.title, compact && styles.compactTitle]}>
              My <Text style={styles.titleBold}>Soundtrack</Text>
            </Text>
            <View style={styles.subtitleSlot}>
              {total === 0 ? (
                <Text numberOfLines={2} style={[styles.subtitle, compact && styles.compactSubtitle]}>
                  Picked fresh for you
                </Text>
              ) : (
                slides.map((slide, idx) => (
                  <Animated.Text
                    key={`text-${slide.id}`}
                    numberOfLines={2}
                    style={[
                      styles.subtitle,
                      styles.subtitleOverlay,
                      compact && styles.compactSubtitle,
                      {
                        opacity: slideOpacity(progress, idx, total),
                        transform: [{ translateY: slideTextY(progress, idx, total) }],
                      },
                    ]}
                  >
                    {'Starting with '}
                    <Text style={styles.artistNames}>{slide.artists}</Text>
                  </Animated.Text>
                ))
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
    marginHorizontal: 18,
  },
  compactWrap: {
    marginTop: 14,
    marginHorizontal: 14,
  },
  stackOuter: {
    paddingTop: 22,
    position: 'relative',
  },
  compactStackOuter: {
    paddingTop: 18,
  },
  ambientGlow: {
    position: 'absolute',
    top: 12,
    bottom: -10,
    left: -10,
    right: -10,
    borderRadius: 34,
    overflow: 'hidden',
    opacity: 0.48,
  },
  compactAmbientGlow: {
    top: 10,
    bottom: -8,
    left: -8,
    right: -8,
    borderRadius: 28,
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
    shadowOpacity: 0.42,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  backScrimFar: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(14, 14, 18, 0.52)',
  },
  backScrimMid: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(14, 14, 18, 0.30)',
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
    height: 242,
    borderRadius: 24,
    backgroundColor: '#141416',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    elevation: 16,
    shadowColor: '#000',
    shadowOpacity: 0.60,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  topGlassRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 18,
  },
  compactCard: {
    height: 208,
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
    backgroundColor: '#FFFFFF',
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
