import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const LOGO_SIZE = 176;

export default function LaunchAnimation({ onFinish }: { onFinish?: () => void }) {
  const started = useRef(false);
  const finished = useRef(false);
  const nativeHidden = useRef(false);
  const [reveal] = useState(() => new Animated.Value(0));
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
    onFinishRef.current?.();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => setVisible(false));
  }, [hideNativeSplash, opacity]);

  const play = useCallback(() => {
    if (started.current) return;
    started.current = true;
    hideNativeSplash();
    Animated.timing(reveal, {
      toValue: 1,
      duration: 560,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished: completed }) => {
      if (completed) finish();
    });
  }, [finish, hideNativeSplash, reveal]);

  useEffect(() => {
    const fallback = setTimeout(finish, 1400);
    return () => clearTimeout(fallback);
  }, [finish]);

  if (!visible) return null;

  return (
    <Animated.View accessible={false} style={[styles.overlay, { opacity }]}>
      <Animated.View style={[styles.logoReveal, { transform: [{ scaleX: reveal }] }]}>
        <Image
          source={require('../assets/adeline-wave-dark.svg')}
          style={styles.image}
          contentFit="contain"
          transition={0}
          onDisplay={play}
          onError={finish}
        />
      </Animated.View>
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
  logoReveal: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  image: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
