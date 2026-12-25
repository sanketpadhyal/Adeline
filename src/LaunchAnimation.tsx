import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function LaunchAnimation({ onFinish }: { onFinish?: () => void }) {
  const started = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = useState(true);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const fallback = setTimeout(() => {
      finish();
    }, 1800);
    return () => {
      clearTimeout(fallback);
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  function finish() {
    if (!visible) return;
    SplashScreen.hide();
    onFinishRef.current?.();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
    });
  }

  function play() {
    if (started.current) return;
    started.current = true;
    SplashScreen.hide();
    timer.current = setTimeout(() => {
      finish();
    }, 900);
  }

  if (!visible) return null;

  return (
    <Animated.View accessible={false} style={[styles.overlay, { opacity }]}>
      <Image
        source={require('../assets/adeline-wave-dark.svg')}
        style={styles.image}
        contentFit="contain"
        transition={0}
        onDisplay={play}
        onError={finish}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#B8F22E',
    zIndex: 9999,
    elevation: 9999,
  },
  image: {
    width: 120,
    height: 120,
  },
});
