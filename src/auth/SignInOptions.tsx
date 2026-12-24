import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Loader from './Loader';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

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
  pending: 'google' | 'guest' | null;
  onGoogle: () => void;
};

export default function SignInOptions({ split, compact, pending, onGoogle }: Props) {
  const [hovered, setHovered] = useState(false);

  return (
    <View style={[styles.options, split && styles.column, compact && styles.compact]}>
      <View style={styles.benefits}>
        {benefits.map(([icon, label]) => (
          <View key={label} style={styles.benefit}>
            <MaterialIcons name={icon} size={21} color="#FFFFFF" />
            <Text style={styles.benefitLabel}>{label}</Text>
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
      <Text style={styles.consent}>
        By continuing, you agree to our <Text style={styles.link}>Terms</Text>, <Text style={styles.link}>Privacy Policy</Text> and <Text style={styles.link}>Cookie Use</Text>.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    marginTop: 'auto',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  column: {
    width: '50%',
    marginTop: 0,
  },
  compact: {
    paddingTop: 12,
    paddingBottom: 12,
  },
  googleButton: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderRadius: 28,
    backgroundColor: '#F8FAFA',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  benefits: {
    gap: 6,
    marginBottom: 28,
    paddingHorizontal: 8,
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
    marginTop: 18,
    paddingHorizontal: 12,
    color: '#8E8E98',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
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
