import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { detectUserCountry } from './geo';
import { getPersistentCached, setPersistentCached } from '../cache/cacheKeeper';
import type { FeedAlbum } from './newbieData';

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
  const [loading, setLoading] = useState(true);
  const internalProgress = useRef(new Animated.Value(0)).current;
  const progress = externalProgress ?? internalProgress;
  const onSlidesLoadedRef = useRef(onSlidesLoaded);
  onSlidesLoadedRef.current = onSlidesLoaded;
  const currentStep = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    setLoading(true);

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
        if (mounted) setLoading(false);
      }
    }

    void load();
    return () => {
      mounted = false;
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

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <View style={[styles.stackOuter, compact && styles.compactStackOuter]}>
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
                source={{ uri: slide.artworkUrl.replace('400x400bb', '100x100bb') }}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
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
                source={{ uri: slide.artworkUrl.replace('400x400bb', '100x100bb') }}
                contentFit="cover"
                cachePolicy="memory-disk"
                allowDownscaling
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
                  cachePolicy="memory-disk"
                  allowDownscaling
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

          <View pointerEvents="none" style={{ position: 'absolute', top: 18, left: 20 }}>
            <Image
              source={require('../../assets/adeline-wave-dark.svg')}
              tintColor="#FFFFFF"
              contentFit="contain"
              style={{ width: compact ? 26 : 30, height: compact ? 26 : 30 }}
            />
          </View>

          <View style={styles.content}>
            <Text numberOfLines={1} style={[styles.title, compact && styles.compactTitle]}>
              My <Text style={styles.titleBold}>Soundtrack</Text>
            </Text>
            <View style={styles.subtitleSlot}>
              {total === 0 && loading ? (
                <View style={styles.loadingSubtitle}>
                  <M3LoadingIndicator size={18} color="#FFFFFF" />
                  <Text numberOfLines={1} style={[styles.subtitle, compact && styles.compactSubtitle]}>
                    Finding your soundtrack
                  </Text>
                </View>
              ) : total === 0 ? (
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

          <View
            style={[
              styles.playWrap,
              compact && styles.compactPlayWrap,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Play My Soundtrack"
              onPress={() => {
                const slide = slides[currentStep.current];
                if (slide) onPress?.(slide.album);
              }}
              android_ripple={{ color: 'rgba(13, 13, 15, 0.18)', borderless: false, foreground: true }}
              style={[styles.playButton, compact && styles.compactPlayButton]}
            >
              {total === 0 && loading ? (
                <M3LoadingIndicator size={compact ? 22 : 25} color="#0D0D0F" />
              ) : (
                <Ionicons
                  name="play"
                  size={compact ? 22 : 25}
                  color="#0D0D0F"
                  style={styles.playGlyph}
                />
              )}
            </Pressable>
          </View>
        </View>
      </View>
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
  loadingSubtitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
