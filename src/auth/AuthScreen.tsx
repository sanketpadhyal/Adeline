import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import MusicArtwork from './MusicArtwork';
import SignInOptions from './SignInOptions';

export default function AuthScreen({ onContinueAsGuest }: { onContinueAsGuest: () => void }) {
  const { colors } = useTheme();

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.icon} />
          <Text accessibilityRole="header" style={[styles.wordmark, { color: colors.onSurface }]}>
            the <Text style={styles.name}>adeline</Text>
          </Text>
        </View>
        <Text style={[styles.tagline, { color: colors.onSurfaceVariant }]}>
          Your free music app
        </Text>
        <MusicArtwork />
        <View style={styles.welcome}>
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
        <SignInOptions />
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={styles.guestFooter}>
        <Pressable
          accessibilityRole="button"
          onPress={onContinueAsGuest}
          style={({ pressed }) => [styles.guestButton, pressed && styles.pressed]}
        >
          <MaterialIcons name="account-circle" size={22} color={colors.onSurfaceVariant} />
          <Text style={[styles.guestLabel, { color: colors.onSurface }]}>Continue as guest</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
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
    fontSize: 28,
    fontWeight: '300',
    letterSpacing: -0.8,
    includeFontPadding: false,
  },
  name: {
    fontWeight: '800',
  },
  welcome: {
    flexGrow: 1,
    alignSelf: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 440,
    paddingHorizontal: 28,
    paddingVertical: 24,
    gap: 10,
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
  pressed: {
    opacity: 0.72,
  },
  tagline: {
    marginTop: 8,
    marginHorizontal: 20,
    fontSize: 15,
    lineHeight: 20,
  },
});
