import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, useWindowDimensions, View } from 'react-native';

const chartUrl = 'https://rss.marketingtools.apple.com/api/v2/in/music/most-played/10/albums.json';

const positions = [
  { offset: 0.07, scale: 1, rotation: '-12deg', layer: 3 },
  { offset: -0.72, scale: 0.86, rotation: '34deg', layer: 2 },
  { offset: 0.74, scale: 0.79, rotation: '-34deg', layer: 1 },
  { offset: -0.39, scale: 0.54, rotation: '18deg', layer: 0 },
  { offset: 0.47, scale: 0.54, rotation: '-18deg', layer: 0 },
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

        await Image.prefetch(uniqueCovers.slice(0, positions.length), 'memory-disk');
        if (!controller.signal.aborted) {
          setCovers(uniqueCovers);
          setIndex(0);
        }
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

    const interval = setInterval(() => {
      Animated.timing(slide, { toValue: -1, duration: 180, useNativeDriver: true })
        .start(({ finished }) => {
          if (!finished) return;
          setIndex((current) => (current + 1) % covers.length);
          slide.setValue(1);
          Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: true }).start();
        });
    }, 3000);

    return () => {
      clearInterval(interval);
      slide.stopAnimation();
      slide.setValue(0);
    };
  }, [covers.length, loading, slide]);

  const visibleCovers = covers
    .slice(index)
    .concat(covers.slice(0, index))
    .slice(0, positions.length);
  const translateX = slide.interpolate({ inputRange: [-1, 1], outputRange: [-28, 28] });
  const opacity = slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] });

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
        <Animated.View style={[styles.cards, { opacity, transform: [{ translateX }] }]}>
          {visibleCovers.map((cover, slot) => {
            const { offset, scale, rotation, layer } = positions[slot];
            const cardSize = size * scale;

            return (
              <Image
                key={cover}
                source={{ uri: cover }}
                cachePolicy="memory-disk"
                contentFit="cover"
                style={[
                  styles.cover,
                  {
                    width: cardSize,
                    height: cardSize,
                    zIndex: layer,
                    transform: [
                      { translateX: size * offset },
                      { perspective: 680 },
                      { rotateY: rotation },
                    ],
                  },
                ]}
              />
            );
          })}
        </Animated.View>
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
    borderRadius: 14,
  },
});
