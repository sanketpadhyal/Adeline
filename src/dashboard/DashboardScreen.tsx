import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Searchbar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AlertPanel from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';

export default function DashboardScreen({ profilePhoto }: { profilePhoto: string | null }) {
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<PanelName | null>(null);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <Text style={styles.wordmark}>the <Text style={styles.name}>adeline</Text></Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check for app updates"
            onPress={() => setPanel('updateUnavailable')}
            style={({ pressed }) => [styles.updateButton, pressed && styles.pressed]}
          >
            <MaterialIcons name="system-update-alt" size={21} color="#E9E9E9" />
          </Pressable>
          {profilePhoto && <Image source={{ uri: profilePhoto }} contentFit="cover" style={styles.profilePhoto} />}
        </View>
      </View>
      <Searchbar
        accessibilityLabel="Search songs and artists"
        placeholder="Search songs, artists, albums"
        value={query}
        onChangeText={setQuery}
        style={styles.search}
        inputStyle={styles.searchInput}
        iconColor="#A8A8A8"
        placeholderTextColor="#878787"
        elevation={0}
      />
      {panel && <AlertPanel name={panel} onClose={() => setPanel(null)} />}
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
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  updateButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8 },
  name: { fontWeight: '800' },
  search: { marginTop: 20, marginHorizontal: 22, height: 52, minHeight: 52, borderRadius: 16, backgroundColor: '#242424', alignItems: 'center' },
  searchInput: { color: '#F3F3F3', fontSize: 15, minHeight: 0, paddingVertical: 0, includeFontPadding: false },
});
