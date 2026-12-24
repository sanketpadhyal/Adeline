import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function LaunchAnimation({ onFinish }: { onFinish?: () => void }) {
  const image = useRef<Image>(null);
  const started = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [visible, setVisible] = useState(true);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  function finish() {
    SplashScreen.hide();
    setVisible(false);
    onFinishRef.current?.();
  }

  async function play() {
    const animation = image.current;
    if (started.current || !animation) return;
    started.current = true;
    SplashScreen.hide();

    try {
      await animation.startAnimating();
      if (image.current === animation) {
        timer.current = setTimeout(() => {
          setVisible(false);
          onFinishRef.current?.();
        }, 1250);
      }
    } catch {
      finish();
    }
  }

  if (!visible) return null;

  return (
    <View accessible={false} style={styles.overlay}>
      <Image
        ref={image}
        source={require('../assets/splash-fast.gif')}
        style={styles.image}
        contentFit="contain"
        autoplay={false}
        onDisplay={play}
        onError={finish}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#B8F22E',
  },
  image: {
    width: 200,
    height: 200,
  },
});
