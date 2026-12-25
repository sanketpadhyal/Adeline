import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function LaunchAnimation({ onFinish }: { onFinish?: () => void }) {
  const finished = useRef(false);
  const nativeHidden = useRef(false);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [opacity] = useState(() => new Animated.Value(1));
  const [visible, setVisible] = useState(true);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const hideNativeSplash = useCallback(() => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    void SplashScreen.hideAsync();
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    hideNativeSplash();
    if (finishTimer.current !== null) clearTimeout(finishTimer.current);
    if (fallbackTimer.current !== null) clearTimeout(fallbackTimer.current);
    onFinishRef.current?.();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => setVisible(false));
  }, [hideNativeSplash, opacity]);

  const play = useCallback(() => {
    if (finished.current || finishTimer.current !== null) return;
    hideNativeSplash();
    finishTimer.current = setTimeout(finish, 320);
  }, [finish, hideNativeSplash]);

  useEffect(() => {
    fallbackTimer.current = setTimeout(finish, 1200);
    return () => {
      if (finishTimer.current !== null) clearTimeout(finishTimer.current);
      if (fallbackTimer.current !== null) clearTimeout(fallbackTimer.current);
    };
  }, [finish]);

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
