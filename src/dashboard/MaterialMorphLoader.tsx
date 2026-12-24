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
  dragProgress,
}: {
  active: boolean;
  dragProgress: Animated.Value;
}) {
  const [shapeIndex, setShapeIndex] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      spin.stopAnimation();
      spin.setValue(0);
      pop.setValue(1);
      setShapeIndex(0);
      return;
    }

    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    spinLoop.start();

    const interval = setInterval(() => {
      setShapeIndex(prev => (prev + 1) % SHAPES.length);
      pop.setValue(0.72);
      Animated.spring(pop, {
        toValue: 1,
        speed: 28,
        bounciness: 8,
        useNativeDriver: true,
      }).start();
    }, 300);

    return () => {
      spinLoop.stop();
      clearInterval(interval);
    };
  }, [active, spin, pop]);

  const activeRotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const dragRotate = dragProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['-120deg', '180deg'],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.iconWrap,
          {
            transform: [{ rotate: active ? activeRotate : dragRotate }, { scale: pop }],
          },
        ]}
      >
        <MaterialCommunityIcons
          name={SHAPES[shapeIndex]}
          size={21}
          color="#FFFFFF"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#212121',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
