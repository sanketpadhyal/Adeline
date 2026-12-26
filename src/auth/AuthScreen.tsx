import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import AlertPanel, { UniversalPanel } from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';
import { signInWithGoogle } from './firebase/google';
import Loader from './Loader';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import MusicArtwork from './MusicArtwork';
import SignInOptions from './SignInOptions';

const REPO_URL = 'https://github.com/sanketpadhyal/Adeline';
const DEV_SITE_URL = 'https://www.sanketpadhyal.site';

export default function AuthScreen({
  onContinueAsGuest,
  ready = true,
}: {
  onContinueAsGuest: () => void;
  ready?: boolean;
}) {
  const { colors } = useTheme();
  const [pending, setPending] = useState<'google' | 'guest' | null>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [diagnostic, setDiagnostic] = useState('');
  const [guestHovered, setGuestHovered] = useState(false);

  const heroProgress = useRef(new Animated.Value(0)).current;
  const optionsProgress = useRef(new Animated.Value(0)).current;
  const footerProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) return;
    const animation = Animated.stagger(80, [
      Animated.timing(heroProgress, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(optionsProgress, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(footerProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [ready, heroProgress, optionsProgress, footerProgress]);

  const makeSlideUp = (progress: Animated.Value, distance: number) => ({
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

  async function enter(method: 'google' | 'guest') {
    if (method === 'guest') {
      setPanel('guestConfirmation');
      return;
    }
    if (pending) return;
    setPending(method);
    let stage = 'Account picker';
    setDiagnostic('');
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 350));
      const result = await signInWithGoogle(next => { stage = next; });
      if (result === 'unavailable') setPanel('googleUnavailable');
    } catch (error) {
      if (__DEV__) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
        const message = error instanceof Error ? error.message : '';
        const safeCode = typeof code === 'string' && /^(auth\/[a-z-]+|ERR_[A-Z_]+)$/.test(code);
        const safeMessage = message.replace(/https?:\/\/\S+|[A-Za-z0-9_-]{40,}/g, '').slice(0, 180);
        setDiagnostic([stage, safeCode ? code : error instanceof TypeError ? 'TypeError' : 'Unknown error', safeMessage].filter(Boolean).join(' · '));
      }
      setPanel('googleFailed');
    } finally {
      setPending(null);
    }
  }
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const height = window.height - insets.top - insets.bottom;
  const split = width >= 680 && width > height && window.fontScale <= 1.3;
  const compact = height < 760;
  const veryCompact = height < 660;
  const columnWidth = Math.min(width / (split ? 2 : 1), 560);
  const artworkSize = Math.round(
    Math.max(112, Math.min(columnWidth * 0.45, height * (split ? 0.34 : veryCompact ? 0.16 : compact ? 0.21 : 0.25))),
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.content, split && styles.columns]}>
        <Animated.View style={[styles.hero, { width: columnWidth }, split && styles.heroSplit, makeSlideUp(heroProgress, 24)]}>
          <View style={[styles.brandRow, compact && styles.compactBrandRow]}>
            <View style={styles.brand}>
              <Image source={require('../../assets/icon.png')} style={[styles.icon, veryCompact && styles.smallIcon]} />
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={1.1}
                style={[styles.wordmark, veryCompact && styles.smallWordmark, { color: colors.onSurface }]}
              >
                the <Text style={styles.name}>adeline</Text>
              </Text>
            </View>
            <View style={styles.brandActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Meet the developer"
                onPress={() => setDevPanelOpen(true)}
                style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
              >
                <Ionicons name="globe-outline" size={25} color={colors.onSurface} />
              </Pressable>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Open Adeline GitHub repository"
                onPress={() => void Linking.openURL(REPO_URL)}
                style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
              >
                <Ionicons name="logo-github" size={26} color={colors.onSurface} />
              </Pressable>
            </View>
          </View>
          <Text style={[styles.tagline, compact && styles.compactTagline, { color: colors.onSurfaceVariant }]}>
            Your free music app
          </Text>
          <MusicArtwork size={artworkSize} compact={compact} />
          <View style={[styles.welcome, compact && styles.compactWelcome, veryCompact && styles.veryCompactWelcome]}>
            <View accessible accessibilityRole="header" accessibilityLabel="Welcome to the adeline" style={styles.welcomeHeading}>
              <Text style={[styles.welcomeIntro, veryCompact && styles.smallText, { color: colors.onSurfaceVariant }]}>Welcome to</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.welcomeTitle, compact && styles.compactWelcomeTitle, veryCompact && styles.veryCompactWelcomeTitle, { color: colors.onSurface }]}
              >
                the <Text style={styles.name}>adeline</Text>
              </Text>
            </View>
            <Text style={[styles.welcomeBody, veryCompact && styles.smallText, { color: colors.onSurfaceVariant }]}>
              Find your next favorite song.
            </Text>
          </View>
        </Animated.View>
        <Animated.View style={[split ? styles.optionsSplit : styles.optionsStacked, makeSlideUp(optionsProgress, 28)]}>
          <SignInOptions split={false} compact={compact} veryCompact={veryCompact} pending={pending} onGoogle={() => enter('google')} />
        </Animated.View>
      </View>
      <Animated.View style={makeSlideUp(footerProgress, 20)}>
      <SafeAreaView edges={['bottom']} style={styles.guestFooter}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue as guest"
          accessibilityState={{ busy: pending === 'guest' }}
          disabled={pending !== null}
          onPress={() => enter('guest')}
          onHoverIn={() => setGuestHovered(true)}
          onHoverOut={() => setGuestHovered(false)}
          android_ripple={{ color: 'rgba(255,255,255,0.10)', foreground: true }}
          style={({ pressed }) => [
            styles.guestButton,
            veryCompact && styles.compactGuestButton,
            guestHovered && !pending && styles.guestHover,
            pressed && Platform.OS !== 'android' && styles.guestPressed,
          ]}
        >
          {pending === 'guest' ? <Loader size={40} light={false} /> : (
            <>
              <MaterialIcons name="account-circle" size={22} color={colors.onSurfaceVariant} />
              <Text style={[styles.guestLabel, { color: colors.onSurface }]}>Continue as guest</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
            </>
          )}
        </Pressable>
      </SafeAreaView>
      </Animated.View>
      {panel && <AlertPanel name={panel} diagnostic={diagnostic} onClose={() => setPanel(null)} onConfirm={panel === 'guestConfirmation' ? onContinueAsGuest : undefined} />}
      {devPanelOpen && (
        <UniversalPanel visible onClose={() => setDevPanelOpen(false)}>
          {closePanel => (
            <View style={styles.devSheet}>
              <Text accessibilityRole="header" style={styles.devTitle}>Meet Developer</Text>
              <View style={styles.devAvatarWrap}>
                <Image source={require('../../assets/developer-avatar.png')} style={styles.devAvatar} />
              </View>
              <Text style={styles.devName}>Sanket Padhyal</Text>
              <Text style={styles.devSubtitle}>Creator of the adeline</Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Visit sanketpadhyal.site"
                onPress={() => {
                  closePanel();
                  void Linking.openURL(DEV_SITE_URL).catch(() => undefined);
                }}
                style={({ pressed }) => [styles.devButton, pressed && styles.devButtonPressed]}
              >
                <Ionicons name="globe-outline" size={19} color="#101010" />
                <Text style={styles.devButtonLabel}>Visit sanketpadhyal.site</Text>
              </Pressable>
            </View>
          )}
        </UniversalPanel>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  columns: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  hero: {
    flexShrink: 1,
    justifyContent: 'space-between',
  },
  heroSplit: {
    justifyContent: 'center',
  },
  optionsStacked: {
    width: '100%',
    flexShrink: 0,
  },
  optionsSplit: {
    width: '50%',
    flexShrink: 1,
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginStart: 20,
    marginEnd: 16,
    gap: 10,
  },
  compactBrandRow: {
    marginTop: 8,
  },
  brand: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: {
    opacity: 0.7,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  smallIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  wordmark: {
    flex: 1,
    fontSize: 25,
    fontWeight: '300',
    letterSpacing: -0.7,
    includeFontPadding: false,
  },
  smallWordmark: {
    fontSize: 22,
  },
  name: {
    fontWeight: '800',
  },
  welcome: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    paddingHorizontal: 28,
    paddingTop: 28,
    paddingBottom: 8,
    gap: 8,
  },
  compactWelcome: {
    paddingTop: 12,
    paddingBottom: 4,
    gap: 4,
  },
  veryCompactWelcome: {
    paddingTop: 6,
    paddingBottom: 2,
    gap: 2,
  },
  welcomeHeading: {
    alignItems: 'center',
    gap: 4,
  },
  welcomeIntro: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
  },
  smallText: {
    fontSize: 13,
    lineHeight: 18,
  },
  welcomeTitle: {
    fontSize: 44,
    fontWeight: '300',
    letterSpacing: -1.8,
    textAlign: 'center',
    includeFontPadding: false,
  },
  compactWelcomeTitle: {
    fontSize: 38,
    letterSpacing: -1.4,
  },
  veryCompactWelcomeTitle: {
    fontSize: 32,
    letterSpacing: -1.2,
  },
  welcomeBody: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  guestFooter: {
    backgroundColor: '#1B1B1B',
  },
  guestButton: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  compactGuestButton: {
    minHeight: 52,
    paddingVertical: 8,
  },
  guestLabel: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  guestHover: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  guestPressed: {
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  tagline: {
    marginTop: 6,
    marginHorizontal: 20,
    fontSize: 15,
    lineHeight: 20,
  },
  compactTagline: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 18,
  },
  devSheet: {
    alignItems: 'center',
    paddingTop: 4,
  },
  devTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 14,
    textAlign: 'center',
  },
  devAvatarWrap: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  devAvatar: {
    width: 108,
    height: 118,
    resizeMode: 'contain',
    marginTop: 8,
  },
  devName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  devSubtitle: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13.5,
    marginTop: 2,
    marginBottom: 22,
    textAlign: 'center',
  },
  devButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  devButtonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.98 }],
  },
  devButtonLabel: {
    color: '#101010',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
