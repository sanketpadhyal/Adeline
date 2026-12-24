import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import MusicDiscovery from './MusicDiscovery';

export default function AuthScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.icon} />
          <Text accessibilityRole="header" style={[styles.wordmark, { color: colors.onSurface }]}>
            the <Text style={styles.name}>adeline</Text>
          </Text>
        </View>
        <Text style={[styles.tagline, { color: colors.onSurfaceVariant }]}>
          Your free music app
        </Text>
        <MusicDiscovery />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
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
  tagline: {
    marginTop: 8,
    marginHorizontal: 20,
    fontSize: 15,
    lineHeight: 20,
  },
});
