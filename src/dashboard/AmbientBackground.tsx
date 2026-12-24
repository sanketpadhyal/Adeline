import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';

const AMBIENT_IMAGES = [
  require('../../assets/ambient/ambient-1.png'),
  require('../../assets/ambient/ambient-2.png'),
  require('../../assets/ambient/ambient-3.png'),
  require('../../assets/ambient/ambient-4.png'),
  require('../../assets/ambient/ambient-5.png'),
] as const;

const SESSION_IMAGE = AMBIENT_IMAGES[Math.floor(Math.random() * AMBIENT_IMAGES.length)];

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

export default function AmbientBackground({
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
  const meshHeight = Math.max(height * 0.86, 620);

  const translateY = scrollY.interpolate({
    inputRange: [0, meshHeight],
    outputRange: [0, -meshHeight * 0.65],
    extrapolate: 'clamp',
  });

  const opacity = scrollY.interpolate({
    inputRange: [0, 220, 460],
    outputRange: [1, 0.45, 0],
    extrapolate: 'clamp',
  });

  const showDynamic = syncEnabled && artworkUrls.length > 0;
  const total = artworkUrls.length;

  return (
    <View pointerEvents="none" style={styles.container}>
      <Animated.View
        style={[
          styles.meshWrap,
          {
            height: meshHeight,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        {showDynamic ? (
          <>
            {artworkUrls.map((url, idx) => (
              <Animated.View
                key={`bg-${idx}-${url}`}
                style={[StyleSheet.absoluteFill, { opacity: slideOpacity(progress, idx, total) }]}
              >
                <Image
                  source={{ uri: url }}
                  contentFit="cover"
                  blurRadius={70}
                  transition={0}
                  style={styles.meshImage}
                />
              </Animated.View>
            ))}
            <LinearGradient
              colors={['rgba(3, 3, 3, 0.28)', 'rgba(3, 3, 3, 0.56)', 'rgba(3, 3, 3, 0.88)', '#030303']}
              locations={[0, 0.34, 0.72, 1]}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : (
          <Image source={SESSION_IMAGE} contentFit="cover" style={styles.meshImage} />
        )}
      </Animated.View>
    </View>
  );
}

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
  },
  meshImage: {
    width: '100%',
    height: '100%',
  },
});
