import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import Loader from './Loader';

const fallbackCountry = 'us';

function chartUrlFor(country: string) {
  return `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/10/songs.json`;
}

async function detectCountryCode(signal: AbortSignal): Promise<string> {
  try {
    const response = await fetch('https://get.geojs.io/v1/ip/country.json', { signal });
    if (!response.ok) return fallbackCountry;
    const data: { country?: unknown } = await response.json();
    if (typeof data.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
      return data.country.toLowerCase();
    }
  } catch {
  }
  return fallbackCountry;
}

type Song = { name: string; artworkUrl100: string };

const positions = [
  { offset: -1.48, scale: 0.54, angle: '48deg', opacity: 0 },
  { offset: -0.92, scale: 0.73, angle: '36deg', opacity: 0.92 },
  { offset: 0, scale: 1, angle: '0deg', opacity: 1 },
  { offset: 0.92, scale: 0.73, angle: '-36deg', opacity: 0.92 },
  { offset: 1.48, scale: 0.54, angle: '-48deg', opacity: 0 },
] as const;

export default function MusicArtwork({ size, compact }: { size: number; compact: boolean }) {
  const [covers, setCovers] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let request: AbortController | undefined;

    async function loadCovers() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      setLoading(true);

      const timeout = setTimeout(() => {
        controller.abort();
        if (request === controller) setLoading(false);
      }, 10000);

      try {
        const country = await detectCountryCode(controller.signal);
        let response = await fetch(chartUrlFor(country), { signal: controller.signal });
        if (!response.ok && country !== fallbackCountry) {
          response = await fetch(chartUrlFor(fallbackCountry), { signal: controller.signal });
        }
        if (!response.ok) return;

        let data: { feed?: { results?: Song[] } } = await response.json();
        let songs = (data.feed?.results ?? []).filter(
          ({ name, artworkUrl100 }) => typeof name === 'string' && typeof artworkUrl100 === 'string',
        );
        if (songs.length === 0 && country !== fallbackCountry) {
          const fallbackResponse = await fetch(chartUrlFor(fallbackCountry), { signal: controller.signal });
          if (fallbackResponse.ok) {
            data = await fallbackResponse.json();
            songs = (data.feed?.results ?? []).filter(
              ({ name, artworkUrl100 }) => typeof name === 'string' && typeof artworkUrl100 === 'string',
            );
          }
        }
        if (songs.length === 0) return;

        const chart = songs.map((song) => ({
          ...song,
          artworkUrl100: song.artworkUrl100.replace('100x100bb', '320x320bb'),
        }));
        await Image.prefetch([...new Set(chart.map((song) => song.artworkUrl100))], 'memory-disk');
        if (!controller.signal.aborted) setCovers(chart);
      } catch {
        return;
      } finally {
        clearTimeout(timeout);
        if (request === controller && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadCovers();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadCovers();
    });

    return () => {
      subscription.remove();
      request?.abort();
      request = undefined;
    };
  }, []);

  useEffect(() => {
    if (loading || covers.length < 2) return;

    slide.setValue(index);
    const animation = Animated.timing(slide, {
      toValue: index + 1,
      duration: 1050,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    const timeout = setTimeout(() => {
      animation.start(({ finished }) => {
        if (finished) setIndex(index + 1);
      });
    }, 2450);

    return () => {
      clearTimeout(timeout);
      animation.stop();
    };
  }, [covers.length, index, loading, slide]);

  const transition = { inputRange: [index, index + 1], extrapolate: 'clamp' as const };
  return (
    <View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.stage, { height: size + 16, marginTop: compact ? 8 : 24 }]}
      >
        {loading ? (
          <Loader size={size} />
        ) : (
          <View style={styles.cards}>
            {covers.length > 0 && positions.slice(1).map((position, slot) => {
              const next = positions[slot];
              const ordinal = index + slot - 1;
              const cover = covers[((ordinal % covers.length) + covers.length) % covers.length];

              return (
                <Animated.View
                  key={ordinal}
                  style={[
                    styles.cover,
                    {
                      width: size,
                      height: size,
                      opacity: slide.interpolate({ ...transition, outputRange: [position.opacity, next.opacity] }),
                      transform: [
                        { translateX: slide.interpolate({ ...transition, outputRange: [position.offset * size, next.offset * size] }) },
                        { perspective: 680 },
                        { rotateY: slide.interpolate({ ...transition, outputRange: [position.angle, next.angle] }) },
                        { scale: slide.interpolate({ ...transition, outputRange: [position.scale, next.scale] }) },
                      ],
                    },
                  ]}
                >
                  <Image
                    source={{ uri: cover.artworkUrl100 }}
                    cachePolicy="memory-disk"
                    contentFit="cover"
                    style={styles.image}
                  />
                </Animated.View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cards: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: {
    position: 'absolute',
  },
  image: {
    flex: 1,
    borderRadius: 14,
  },
});
