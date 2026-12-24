import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from 'react-native-paper';

const alternateProviders = [
  { name: 'Email', icon: 'mail-outline' },
  { name: 'Apple', icon: 'logo-apple' },
] as const;

function showSignInStatus(provider: string) {
  Alert.alert(`Continue with ${provider}`, 'This sign-in option isn’t connected yet.');
}

export default function SignInOptions() {
  const { colors } = useTheme();
  const borderColor = colors.outlineVariant;

  return (
    <View style={styles.options}>
      <View style={styles.alternatives}>
        {alternateProviders.map(({ name, icon }) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={`Continue with ${name}`}
            onPress={() => showSignInStatus(name)}
            style={({ pressed }) => [styles.iconButton, { borderColor }, pressed && styles.pressed]}
          >
            <Ionicons name={icon} size={24} color={colors.onSurface} />
          </Pressable>
        ))}
      </View>
      <View style={styles.divider}>
        <View style={[styles.line, { backgroundColor: borderColor }]} />
        <Text style={{ color: colors.onSurfaceVariant }}>or</Text>
        <View style={[styles.line, { backgroundColor: borderColor }]} />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => showSignInStatus('Google')}
        style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}
      >
        <Image source={require('../../assets/google-logo.png')} style={styles.googleLogo} />
        <Text style={styles.googleLabel}>Continue with Google</Text>
      </Pressable>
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
    paddingTop: 32,
    paddingBottom: 28,
    gap: 20,
  },
  alternatives: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  googleButton: {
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
  pressed: {
    opacity: 0.75,
  },
});
