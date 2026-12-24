import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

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

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function loadCovers() {
      try {
        const response = await fetch(chartUrl, { signal: controller.signal });
        if (!response.ok) return;

        const data: { feed?: { results?: { artworkUrl100?: string }[] } } = await response.json();
        const artwork = (data.feed?.results ?? [])
          .flatMap(({ artworkUrl100 }) =>
            typeof artworkUrl100 === 'string' ? [artworkUrl100.replace('100x100bb', '320x320bb')] : [],
          );
        if (!controller.signal.aborted) setCovers([...new Set(artwork)].slice(0, positions.length));
      } catch {
        return;
      } finally {
        clearTimeout(timeout);
      }
    }

    void loadCovers();
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, []);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.stage, { height: size + 16 }]}
    >
      {covers.map((cover, index) => {
        const { offset, scale, rotation, layer } = positions[index];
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
  cover: {
    position: 'absolute',
    borderRadius: 14,
  },
});
