import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import AlertPanel from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';
import { signInWithGoogle } from './firebase/google';
import Loader from './Loader';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import MusicArtwork from './MusicArtwork';
import SignInOptions from './SignInOptions';

export default function AuthScreen({ onContinueAsGuest }: { onContinueAsGuest: () => void }) {
  const { colors } = useTheme();
  const [pending, setPending] = useState<'google' | 'guest' | null>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [diagnostic, setDiagnostic] = useState('');
  const [guestHovered, setGuestHovered] = useState(false);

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
  const compact = height < 780;
  const columnWidth = Math.min(width / (split ? 2 : 1), 560);
  const artworkSize = Math.min(columnWidth * 0.39, height * (split ? 0.32 : compact ? 0.18 : 0.22));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.content, split && styles.columns]}>
        <View style={{ width: columnWidth }}>
          <View style={styles.brand}>
            <Image source={require('../../assets/icon.png')} style={styles.icon} />
            <Text accessibilityRole="header" style={[styles.wordmark, { color: colors.onSurface }]}>
              the <Text style={styles.name}>adeline</Text>
            </Text>
          </View>
          <Text style={[styles.tagline, { color: colors.onSurfaceVariant }]}>
            Your free music app
          </Text>
          <MusicArtwork size={artworkSize} compact={compact} />
          <View style={[styles.welcome, compact && styles.compactWelcome]}>
            <View accessible accessibilityRole="header" accessibilityLabel="Welcome to the adeline" style={styles.welcomeHeading}>
              <Text style={[styles.welcomeIntro, { color: colors.onSurfaceVariant }]}>Welcome to</Text>
              <Text style={[styles.welcomeTitle, { color: colors.onSurface }]}>
                the <Text style={styles.name}>adeline</Text>
              </Text>
            </View>
            <Text style={[styles.welcomeBody, { color: colors.onSurfaceVariant }]}>
              Find your next favorite song.
            </Text>
          </View>
        </View>
        <SignInOptions split={split} compact={compact} pending={pending} onGoogle={() => enter('google')} />
      </ScrollView>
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
      {panel && <AlertPanel name={panel} diagnostic={diagnostic} onClose={() => setPanel(null)} onConfirm={panel === 'guestConfirmation' ? onContinueAsGuest : undefined} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columns: {
    flexDirection: 'row',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 16,
    marginStart: 20,
    marginEnd: 20,
    gap: 10,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  wordmark: {
    flexShrink: 1,
    fontSize: 28,
    fontWeight: '300',
    letterSpacing: -0.8,
    includeFontPadding: false,
  },
  name: {
    fontWeight: '800',
  },
  welcome: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    paddingHorizontal: 28,
    paddingTop: 40,
    paddingBottom: 12,
    gap: 10,
  },
  compactWelcome: {
    paddingTop: 12,
    paddingBottom: 4,
    gap: 6,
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
  welcomeTitle: {
    fontSize: 44,
    fontWeight: '300',
    letterSpacing: -1.8,
    textAlign: 'center',
    includeFontPadding: false,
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
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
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
    marginTop: 8,
    marginHorizontal: 20,
    fontSize: 15,
    lineHeight: 20,
  },
});
