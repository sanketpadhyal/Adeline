import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from 'react-native-paper';

const chartUrl = 'https://rss.marketingtools.apple.com/api/v2/in/music/most-played/10/songs.json';

type Song = { name: string; artworkUrl100: string };

const positions = [
  { offset: -1.48, scale: 0.54, angle: '48deg', opacity: 0 },
  { offset: -0.92, scale: 0.73, angle: '36deg', opacity: 0.92 },
  { offset: 0, scale: 1, angle: '0deg', opacity: 1 },
  { offset: 0.92, scale: 0.73, angle: '-36deg', opacity: 0.92 },
  { offset: 1.48, scale: 0.54, angle: '-48deg', opacity: 0 },
] as const;

export default function MusicArtwork() {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.39, height * 0.4, 224);
  const [covers, setCovers] = useState<Song[]>([]);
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

        const data: { feed?: { results?: Song[] } } = await response.json();
        const songs = (data.feed?.results ?? []).filter(
          ({ name, artworkUrl100 }) => typeof name === 'string' && typeof artworkUrl100 === 'string',
        );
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
  const currentSong = covers[index % covers.length];

  return (
    <View>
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
      {!loading && currentSong && (
        <View accessible accessibilityLabel={currentSong.name} style={styles.caption}>
          {[0, 1].slice(0, covers.length).map((offset) => {
            const ordinal = index + offset;
            const name = covers[ordinal % covers.length].name;
            const timing = {
              inputRange: [index, index + 0.3, index + 0.7, index + 1],
              extrapolate: 'clamp' as const,
            };
            const transform = [{
              translateX: slide.interpolate({
                ...transition,
                outputRange: [24 * offset, 24 * (offset - 1)],
              }),
            }];

            return (
              <Animated.View key={ordinal} style={[styles.titleLayer, { transform }]}>
                <Animated.Text
                  numberOfLines={1}
                  importantForAccessibility="no"
                  style={[
                    styles.title,
                    styles.softTitle,
                    {
                      color: colors.onSurface,
                      textShadowColor: colors.onSurface,
                      opacity: slide.interpolate({
                        ...timing,
                        outputRange: offset === 0 ? [0, 0.68, 0, 0] : [0, 0, 0.68, 0],
                      }),
                    },
                  ]}
                >
                  {name}
                </Animated.Text>
                <Animated.Text
                  numberOfLines={1}
                  importantForAccessibility="no"
                  style={[
                    styles.title,
                    {
                      color: colors.onSurface,
                      opacity: slide.interpolate({
                        ...timing,
                        outputRange: offset === 0 ? [1, 0.12, 0, 0] : [0, 0, 0.12, 1],
                      }),
                    },
                  ]}
                >
                  {name}
                </Animated.Text>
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
  caption: {
    height: 30,
    marginTop: 6,
    marginHorizontal: 24,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  titleLayer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  title: {
    position: 'absolute',
    width: '100%',
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
  },
  softTitle: {
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 7,
  },
  cover: {
    position: 'absolute',
  },
  image: {
    flex: 1,
    borderRadius: 14,
  },
});
