import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

const chartUrl = 'https://rss.marketingtools.apple.com/api/v2/in/music/most-played/10/albums.json';

const positions = [
  { offset: -1.16, scale: 0.56, angle: '48deg', opacity: 0, depth: 0 },
  { offset: -0.91, scale: 0.56, angle: '42deg', opacity: 0.48, depth: 1 },
  { offset: -0.67, scale: 0.8, angle: '34deg', opacity: 0.92, depth: 2 },
  { offset: 0, scale: 1, angle: '0deg', opacity: 1, depth: 4 },
  { offset: 0.67, scale: 0.8, angle: '-34deg', opacity: 0.92, depth: 3 },
  { offset: 0.91, scale: 0.56, angle: '-42deg', opacity: 0.48, depth: 1 },
  { offset: 1.16, scale: 0.56, angle: '-48deg', opacity: 0, depth: 0 },
] as const;

export default function MusicArtwork() {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.42, height * 0.4, 224);
  const [covers, setCovers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;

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
        const response = await fetch(chartUrl, { signal: controller.signal });
        if (!response.ok) return;

        const data: { feed?: { results?: { artworkUrl100?: string }[] } } = await response.json();
        const artwork = (data.feed?.results ?? [])
          .flatMap(({ artworkUrl100 }) =>
            typeof artworkUrl100 === 'string' ? [artworkUrl100.replace('100x100bb', '320x320bb')] : [],
          );
        const uniqueCovers = [...new Set(artwork)];
        if (uniqueCovers.length === 0) return;

        await Image.prefetch(uniqueCovers, 'memory-disk');
        if (!controller.signal.aborted) setCovers(uniqueCovers);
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

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.stage, { height: size + 16 }]}
    >
      {loading ? (
        <Image
          source={require('../../assets/skeleton.gif')}
          contentFit="contain"
          style={{ width: size, height: size }}
        />
      ) : (
        <View style={styles.cards}>
          {covers.length > 0 && positions.slice(1).map((position, slot) => {
            const next = positions[slot];
            const ordinal = index + slot - 2;
            const cover = covers[((ordinal % covers.length) + covers.length) % covers.length];
            const range = { inputRange: [index, index + 1], extrapolate: 'clamp' as const };

            return (
              <Animated.View
                key={ordinal}
                style={[
                  styles.cover,
                  {
                    width: size,
                    height: size,
                    zIndex: position.depth,
                    opacity: slide.interpolate({ ...range, outputRange: [position.opacity, next.opacity] }),
                    transform: [
                      { translateX: slide.interpolate({ ...range, outputRange: [position.offset * size, next.offset * size] }) },
                      { perspective: 680 },
                      { rotateY: slide.interpolate({ ...range, outputRange: [position.angle, next.angle] }) },
                      { scale: slide.interpolate({ ...range, outputRange: [position.scale, next.scale] }) },
                    ],
                  },
                ]}
              >
                <Image
                  source={{ uri: cover }}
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
  );
}

const styles = StyleSheet.create({
  stage: {
    marginTop: 24,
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
