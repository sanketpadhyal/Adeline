import * as ExpoSplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

void ExpoSplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function SplashScreen() {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: 350,
      useNativeDriver: true,
    });
    const timer = setTimeout(() => {
      fade.start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }, 1800);

    return () => {
      clearTimeout(timer);
      fade.stop();
    };
  }, [opacity]);

  if (!visible) return null;

  return (
    <Animated.View
      onLayout={ExpoSplashScreen.hide}
      style={[styles.overlay, { backgroundColor: colors.background, opacity }]}
      accessibilityViewIsModal
    >
      <View style={styles.brand}>
        <Image source={require('../assets/icon.png')} style={styles.icon} />
        <Text accessibilityRole="header" style={styles.wordmark}>adeline</Text>
      </View>
      <View style={[styles.footer, { bottom: bottom + 32 }]}>
        <Text style={[styles.from, { color: colors.onSurfaceVariant }]}>from</Text>
        <Text style={styles.footerBrand}>ADELINE</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 16,
  },
  wordmark: {
    color: '#FFFFFF',
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: -1.5,
    includeFontPadding: false,
  },
  footer: {
    position: 'absolute',
    alignItems: 'center',
    gap: 4,
  },
  from: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
  },
  footerBrand: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 3.2,
  },
});
