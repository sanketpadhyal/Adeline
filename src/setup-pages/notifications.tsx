import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export async function needsNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (typeof Platform.Version === 'number' && Platform.Version < 33) return false;
  try {
    const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return !granted;
  } catch {
    return false;
  }
}

export default function NotificationsSetup({
  onDone,
  ready = true,
}: {
  onDone: () => void;
  ready?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const compact = height < 720;
  const veryCompact = height < 620;
  const [busy, setBusy] = useState(false);

  const artProgress = useRef(new Animated.Value(0)).current;
  const copyProgress = useRef(new Animated.Value(0)).current;
  const actionProgress = useRef(new Animated.Value(0)).current;
  const exitProgress = useRef(new Animated.Value(0)).current;

  function finishWithAnimation() {
    Animated.timing(exitProgress, {
      toValue: 1,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onDone());
  }

  useEffect(() => {
    if (!ready) return;
    const animation = Animated.stagger(85, [
      Animated.timing(artProgress, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(copyProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(actionProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [ready, artProgress, copyProgress, actionProgress]);

  const slideUp = (progress: Animated.Value, distance: number) => ({
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [distance, 0],
        }),
      },
    ],
  });

  async function requestPermission() {
    if (busy) return;
    setBusy(true);
    try {
      if (Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
    } finally {
      setBusy(false);
      finishWithAnimation();
    }
  }

  const cardWidth = Math.min(width - 80, compact ? 238 : 268);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <Animated.View
        style={[
          styles.container,
          compact && styles.compactContainer,
          {
            opacity: exitProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ translateY: exitProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }],
          },
        ]}
      >
        <View style={styles.main}>
          <Animated.View style={[styles.illustrationWrap, { width: cardWidth + 16 }, slideUp(artProgress, 24)]}>
            <View style={[styles.cardLayer, styles.cardBack2, { width: cardWidth - 16 }]} />
            <View style={[styles.cardLayer, styles.cardBack1, { width: cardWidth - 8 }]} />
            <View style={[styles.cardFront, { width: cardWidth }]}>
              <View style={styles.cardHeader}>
                <Image source={require('../../assets/icon.png')} style={styles.appBadge} />
                <Text style={styles.appLabel}>ADELINE</Text>
              </View>
              <View style={styles.barLong} />
              <View style={styles.barShort} />
            </View>
          </Animated.View>

          <Animated.View style={[styles.copy, compact && styles.compactCopy, slideUp(copyProgress, 22)]}>
            <Text style={[styles.title, veryCompact && styles.smallTitle]}>
              Turn on notifications
            </Text>
            <Text style={[styles.subtitle, veryCompact && styles.smallSubtitle]}>
              Get updates about new music, playlists, releases and more.
            </Text>
          </Animated.View>

          <Animated.View style={[styles.actions, compact && styles.compactActions, slideUp(actionProgress, 22)]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Turn on notifications"
              disabled={busy}
              onPress={() => void requestPermission()}
              style={({ pressed }) => [
                styles.primaryButton,
                compact && styles.compactPrimaryButton,
                pressed && styles.primaryPressed,
              ]}
            >
              <Text style={styles.primaryLabel}>Turn on notifications</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Not now"
              disabled={busy}
              onPress={finishWithAnimation}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.secondaryPressed]}
            >
              <Text style={styles.secondaryLabel}>Not now</Text>
            </Pressable>
          </Animated.View>
        </View>

        <Animated.View style={[styles.footer, slideUp(actionProgress, 16)]}>
          <Text style={[styles.footnote, veryCompact && styles.smallFootnote]}>
            Manage your notification categories in Settings at any time.
          </Text>
        </Animated.View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#131313',
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 28,
    overflow: 'hidden',
  },
  compactContainer: {
    paddingTop: 14,
    paddingBottom: 18,
  },
  main: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationWrap: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLayer: {
    position: 'absolute',
    height: 82,
    borderRadius: 14,
    backgroundColor: '#E5E7EB',
  },
  cardBack2: {
    top: 4,
    opacity: 0.72,
  },
  cardBack1: {
    top: 10,
    opacity: 0.88,
  },
  cardFront: {
    marginTop: 12,
    backgroundColor: '#F8FAFA',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  appBadge: {
    width: 18,
    height: 18,
    borderRadius: 5,
  },
  appLabel: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  barLong: {
    height: 7,
    width: '88%',
    borderRadius: 4,
    backgroundColor: '#D4D4D8',
    marginBottom: 7,
  },
  barShort: {
    height: 7,
    width: '48%',
    borderRadius: 4,
    backgroundColor: '#D4D4D8',
  },
  copy: {
    marginTop: 42,
    alignItems: 'center',
    gap: 14,
  },
  compactCopy: {
    marginTop: 28,
    gap: 10,
  },
  title: {
    color: '#F7F9F9',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  smallTitle: {
    fontSize: 24,
  },
  subtitle: {
    color: '#B3B3B8',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    maxWidth: 320,
  },
  smallSubtitle: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  actions: {
    marginTop: 38,
    alignItems: 'center',
    gap: 16,
    width: '100%',
  },
  compactActions: {
    marginTop: 26,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: '#F8FAFA',
    borderRadius: 999,
    minHeight: 54,
    minWidth: 230,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactPrimaryButton: {
    minHeight: 48,
    paddingHorizontal: 28,
  },
  primaryPressed: {
    opacity: 0.86,
  },
  primaryLabel: {
    color: '#111316',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 999,
  },
  secondaryPressed: {
    opacity: 0.65,
  },
  secondaryLabel: {
    color: '#F7F9F9',
    fontSize: 16,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  footnote: {
    color: '#A1A1AA',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  smallFootnote: {
    fontSize: 12,
    lineHeight: 17,
  },
});
