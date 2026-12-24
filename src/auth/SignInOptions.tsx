import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

export default function SignInOptions() {
  return (
    <View style={styles.options}>
      <Pressable
        accessibilityRole="button"
        onPress={() => Alert.alert('Continue with Google', 'This sign-in option isn’t connected yet.')}
        style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}
      >
        <Image source={require('../../assets/google-logo.png')} style={styles.googleLogo} />
        <Text style={styles.googleLabel}>Continue with Google</Text>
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
    paddingTop: 32,
    paddingBottom: 28,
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
  pressed: {
    opacity: 0.75,
  },
});
