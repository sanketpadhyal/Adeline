import { Image } from 'expo-image';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';

const AMBIENT_IMAGES = [
  require('../../assets/ambient/ambient-1.png'),
  require('../../assets/ambient/ambient-2.png'),
  require('../../assets/ambient/ambient-3.png'),
  require('../../assets/ambient/ambient-4.png'),
  require('../../assets/ambient/ambient-5.png'),
] as const;

const SESSION_IMAGE = AMBIENT_IMAGES[Math.floor(Math.random() * AMBIENT_IMAGES.length)];

export default function AmbientBackground({ scrollY }: { scrollY: Animated.Value }) {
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
        <Image source={SESSION_IMAGE} contentFit="cover" style={styles.meshImage} />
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
