import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function DashboardScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <Text style={styles.wordmark}>the <Text style={styles.name}>adeline</Text></Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Music" style={({ pressed }) => [styles.musicButton, pressed && styles.pressed]}>
          <MaterialIcons name="graphic-eq" size={24} color="#131313" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#131313',
  },
  header: {
    marginTop: 12,
    marginHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 40, height: 40, borderRadius: 11 },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8 },
  name: { fontWeight: '800' },
  musicButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#B8F22E', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.76 },
});
