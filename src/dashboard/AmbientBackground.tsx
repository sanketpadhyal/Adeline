import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

const AMBIENT_IMAGES = [
  require('../../assets/ambient/ambient-1.png'),
  require('../../assets/ambient/ambient-2.png'),
  require('../../assets/ambient/ambient-3.png'),
  require('../../assets/ambient/ambient-4.png'),
  require('../../assets/ambient/ambient-5.png'),
] as const;

const SESSION_IMAGE = AMBIENT_IMAGES[Math.floor(Math.random() * AMBIENT_IMAGES.length)];
const FADE_EASE = Easing.bezier(0.22, 1, 0.36, 1);

function toTinyUrl(url: string) {
  return url.replace(/\d+x\d+bb/, '100x100bb');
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

function AmbientBackground({
  scrollY,
  progress,
  artworkUrls = [],
  syncEnabled = false,
}: {
  scrollY: Animated.Value;
  progress: Animated.Value;
  artworkUrls?: string[];
  syncEnabled?: boolean;
}) {
  const { height } = useWindowDimensions();
  const meshHeight = Math.max(height, 760);
  const showDynamic = syncEnabled && artworkUrls.length > 0;
  const total = artworkUrls.length;
  const dynamicReveal = useRef(new Animated.Value(showDynamic ? 1 : 0)).current;
  const staticReveal = useRef(new Animated.Value(syncEnabled ? 0 : 1)).current;

  useEffect(() => {
    Animated.timing(dynamicReveal, {
      toValue: showDynamic ? 1 : 0,
      duration: showDynamic ? 950 : 650,
      easing: FADE_EASE,
      useNativeDriver: true,
    }).start();
  }, [showDynamic, dynamicReveal]);

  useEffect(() => {
    Animated.timing(staticReveal, {
      toValue: syncEnabled ? 0 : 1,
      duration: 650,
      easing: FADE_EASE,
      useNativeDriver: true,
    }).start();
  }, [syncEnabled, staticReveal]);

  const translateY = scrollY.interpolate({
    inputRange: [0, meshHeight],
    outputRange: [0, -meshHeight * 0.45],
    extrapolate: 'clamp',
  });

  const opacity = scrollY.interpolate({
    inputRange: [0, 260, 560],
    outputRange: [1, 0.5, 0],
    extrapolate: 'clamp',
  });

  return (
    <View pointerEvents="none" style={styles.container}>
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          styles.meshWrap,
          {
            height: meshHeight,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: staticReveal }]}>
          <Image source={SESSION_IMAGE} contentFit="cover" style={styles.meshImage} />
        </Animated.View>
        {artworkUrls.length > 0 && (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: dynamicReveal }]}>
            {artworkUrls.map((url, idx) => (
              <Animated.View
                key={`bg-${idx}-${url}`}
                style={[StyleSheet.absoluteFill, { opacity: slideOpacity(progress, idx, total) }]}
              >
                <Image
                  source={{ uri: toTinyUrl(url) }}
                  contentFit="cover"
                  blurRadius={24}
                  cachePolicy="memory-disk"
                  transition={showDynamic ? 500 : 0}
                  style={styles.meshImage}
                />
              </Animated.View>
            ))}
          </Animated.View>
        )}
      </Animated.View>
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(3, 3, 3, 0.24)',
          'rgba(3, 3, 3, 0.48)',
          'rgba(3, 3, 3, 0.78)',
          'rgba(3, 3, 3, 0.94)',
          'rgba(3, 3, 3, 1)',
          'rgba(3, 3, 3, 1)',
        ]}
        locations={[0, 0.28, 0.52, 0.68, 0.80, 1]}
        style={styles.globalFade}
      />
    </View>
  );
}

export default memo(AmbientBackground);

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#030303',
    overflow: 'hidden',
  },
  meshWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  globalFade: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
  },
  meshImage: {
    width: '100%',
    height: '100%',
  },
});
