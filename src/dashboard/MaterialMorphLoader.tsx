import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const SHAPES: (keyof typeof MaterialCommunityIcons.glyphMap)[] = [
  'decagram',
  'hexagon',
  'star-four-points',
  'rhombus',
  'square-rounded',
  'clover',
];

export default function MaterialMorphLoader({
  active,
  pullProgress,
}: {
  active: boolean;
  pullProgress: Animated.AnimatedInterpolation<number>;
}) {
  const [shapeIndex, setShapeIndex] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      spin.stopAnimation();
      spin.setValue(0);
      setShapeIndex(0);
      return;
    }

    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    spinLoop.start();

    const interval = setInterval(() => {
      setShapeIndex(prev => (prev + 1) % SHAPES.length);
      pop.setValue(0.68);
      Animated.spring(pop, {
        toValue: 1,
        speed: 26,
        bounciness: 10,
        useNativeDriver: true,
      }).start();
    }, 320);

    return () => {
      spinLoop.stop();
      clearInterval(interval);
    };
  }, [active, spin, pop]);

  const activeRotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const dragRotate = pullProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['-90deg', '180deg'],
    extrapolate: 'clamp',
  });

  const dragScale = pullProgress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0.55, 0.85, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.iconWrap,
          {
            transform: [
              { rotate: active ? activeRotate : dragRotate },
              { scale: active ? pop : dragScale },
            ],
          },
        ]}
      >
        <MaterialCommunityIcons
          name={SHAPES[shapeIndex]}
          size={24}
          color="#B8F22E"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1B1C1E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
