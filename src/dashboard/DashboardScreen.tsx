import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function DashboardScreen({ profilePhoto }: { profilePhoto: string | null }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <Text style={styles.wordmark}>the <Text style={styles.name}>adeline</Text></Text>
        </View>
        {profilePhoto && (
          <Image source={{ uri: profilePhoto }} contentFit="cover" style={styles.profilePhoto} />
        )}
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
  profilePhoto: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#292929' },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8 },
  name: { fontWeight: '800' },
});
