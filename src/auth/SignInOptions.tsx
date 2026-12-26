import { useState } from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Loader from './Loader';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

const TERMS_URL = 'https://github.com/sanketpadhyal/Adeline#terms-and-conditions';
const PRIVACY_URL = 'https://github.com/sanketpadhyal/Adeline#privacy-policy';
const COOKIE_URL = 'https://github.com/sanketpadhyal/Adeline#cookie-use';

function openExternalUrl(url: string) {
  void Linking.openURL(url).catch(() => undefined);
}

const benefits = [
  ['play-circle-outline', 'Stream music in the background'],
  ['download-for-offline', 'Download for offline listening'],
  ['explore', 'Discover what is trending'],
  ['queue-music', 'Build playlists you love'],
  ['block', 'Listen without interruptions'],
] as const;

type Props = {
  split: boolean;
  compact: boolean;
  veryCompact?: boolean;
  pending: 'google' | 'guest' | null;
  onGoogle: () => void;
};

export default function SignInOptions({ split, compact, veryCompact = false, pending, onGoogle }: Props) {
  const [hovered, setHovered] = useState(false);

  return (
    <View style={[styles.options, split && styles.column, compact && styles.compact, veryCompact && styles.veryCompact]}>
      <View style={[styles.benefits, compact && styles.compactBenefits, veryCompact && styles.veryCompactBenefits]}>
        {benefits.map(([icon, label]) => (
          <View key={label} style={styles.benefit}>
            <MaterialIcons name={icon} size={veryCompact ? 18 : 21} color="#FFFFFF" />
            <Text style={[styles.benefitLabel, veryCompact && styles.smallBenefitLabel]}>{label}</Text>
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        accessibilityState={{ busy: pending === 'google' }}
        disabled={pending !== null}
        onPress={onGoogle}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        android_ripple={{ color: 'rgba(0,0,0,0.10)', foreground: true }}
        style={({ pressed }) => [
          styles.googleButton,
          veryCompact && styles.compactGoogleButton,
          hovered && !pending && styles.hovered,
          pressed && Platform.OS !== 'android' && styles.pressed,
        ]}
      >
        {pending === 'google' ? <Loader light size={32} /> : (
          <>
            <Image source={require('../../assets/google-logo.png')} style={styles.googleLogo} />
            <Text style={styles.googleLabel}>Continue with Google</Text>
          </>
        )}
      </Pressable>
      <Text style={[styles.consent, compact && styles.compactConsent, veryCompact && styles.veryCompactConsent]}>
        By continuing, you agree to our{' '}
        <Text accessibilityRole="link" onPress={() => openExternalUrl(TERMS_URL)} style={styles.link}>Terms</Text>,{' '}
        <Text accessibilityRole="link" onPress={() => openExternalUrl(PRIVACY_URL)} style={styles.link}>Privacy Policy</Text> and{' '}
        <Text accessibilityRole="link" onPress={() => openExternalUrl(COOKIE_URL)} style={styles.link}>Cookie Use</Text>.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 22,
  },
  column: {
    width: '50%',
    marginTop: 0,
  },
  compact: {
    paddingTop: 8,
    paddingBottom: 14,
  },
  veryCompact: {
    paddingTop: 6,
    paddingBottom: 10,
  },
  googleButton: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
    borderRadius: 28,
    backgroundColor: '#F8FAFA',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  compactGoogleButton: {
    minHeight: 48,
    paddingVertical: 8,
  },
  benefits: {
    gap: 6,
    marginBottom: 22,
    paddingHorizontal: 8,
  },
  compactBenefits: {
    gap: 4,
    marginBottom: 14,
  },
  veryCompactBenefits: {
    gap: 3,
    marginBottom: 10,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitLabel: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  smallBenefitLabel: {
    fontSize: 13,
  },
  googleLogo: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  googleLabel: {
    color: '#11181C',
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'center',
  },
  consent: {
    marginTop: 14,
    paddingHorizontal: 12,
    color: '#8E8E98',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  compactConsent: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 17,
  },
  veryCompactConsent: {
    marginTop: 8,
    fontSize: 11.5,
    lineHeight: 16,
  },
  link: {
    color: '#75AFFF',
    fontWeight: '600',
  },
  hovered: {
    backgroundColor: '#E4E6E6',
  },
  pressed: {
    backgroundColor: '#DFE1E1',
  },
});
