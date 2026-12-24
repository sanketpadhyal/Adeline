import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Track = { name: string; artistName: string; artworkUrl100: string; url: string };
const chartUrl = 'https://rss.marketingtools.apple.com/api/v2/in/music/most-played/25/songs.json';

export default function DashboardScreen() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(chartUrl, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Chart unavailable');
        return response.json() as Promise<{ feed?: { results?: Track[] } }>;
      })
      .then(data => setTracks(data.feed?.results ?? []))
      .catch(() => setTracks([]))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const featured = tracks[0];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <Image source={require('../../assets/icon.png')} style={styles.logo} />
            <Text style={styles.wordmark}>the <Text style={styles.adeline}>adeline</Text></Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Music" style={({ pressed }) => [styles.musicButton, pressed && styles.pressed]}>
            <MaterialIcons name="graphic-eq" size={23} color="#10110D" />
          </Pressable>
        </View>
        <Text style={styles.tagline}>Your free music app</Text>

        <View style={styles.sectionTop}>
          <View>
            <Text style={styles.eyebrow}>MADE FOR YOUR MOMENT</Text>
            <Text style={styles.sectionTitle}>Find your sound</Text>
          </View>
          <View style={styles.country}><Ionicons name="location" size={13} color="#B8F22E" /><Text style={styles.countryText}>INDIA</Text></View>
        </View>

        {featured ? (
          <View style={styles.hero}>
            <Image source={{ uri: featured.artworkUrl100.replace('100x100bb', '600x600bb') }} contentFit="cover" style={StyleSheet.absoluteFill} />
            <View style={styles.heroShade} />
            <View style={styles.heroCopy}>
              <View style={styles.trendingPill}><View style={styles.liveDot} /><Text style={styles.trendingText}>TRENDING NOW</Text></View>
              <Text numberOfLines={2} style={styles.heroTitle}>{featured.name}</Text>
              <Text numberOfLines={1} style={styles.heroArtist}>{featured.artistName}</Text>
              <Pressable accessibilityRole="button" style={({ pressed }) => [styles.playButton, pressed && styles.pressed]}>
                <Ionicons name="play" size={17} color="#10110D" /><Text style={styles.playText}>PLAY</Text>
              </Pressable>
            </View>
            <View style={styles.heroIndex}><Text style={styles.heroIndexText}>01</Text><View style={styles.indexRule} /><Text style={styles.heroIndexSmall}>INDIA TOP 25</Text></View>
          </View>
        ) : loading ? (
          <View style={styles.loading}><ActivityIndicator color="#B8F22E" /><Text style={styles.loadingText}>Finding today’s sound</Text></View>
        ) : (
          <View style={styles.loading}><MaterialIcons name="wifi-off" size={23} color="#A6A6A6" /><Text style={styles.loadingText}>Music charts are unavailable right now.</Text></View>
        )}

        <View style={styles.rowHeading}><View><Text style={styles.eyebrow}>RIGHT NOW IN INDIA</Text><Text style={styles.rowTitle}>Trending songs</Text></View><Pressable accessibilityRole="button" style={styles.seeAll}><Text style={styles.seeAllText}>SEE ALL</Text><Ionicons name="arrow-forward" size={14} color="#B8F22E" /></Pressable></View>
        {loading && tracks.length === 0 ? <View style={styles.loadingRow}><ActivityIndicator color="#B8F22E" /></View> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trackRow}>
            {tracks.slice(0, 10).map((track, index) => (
              <Pressable accessibilityRole="button" key={track.url} style={({ pressed }) => [styles.trackCard, pressed && styles.pressed]}>
                <View style={styles.coverWrap}>
                  <Image source={{ uri: track.artworkUrl100.replace('100x100bb', '320x320bb') }} contentFit="cover" style={styles.cover} />
                  <View style={styles.rank}><Text style={styles.rankText}>{String(index + 1).padStart(2, '0')}</Text></View>
                  <View style={styles.miniPlay}><Ionicons name="play" size={14} color="#111" /></View>
                </View>
                <Text numberOfLines={1} style={styles.trackName}>{track.name}</Text>
                <Text numberOfLines={1} style={styles.trackArtist}>{track.artistName}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View style={styles.editorial}>
          <View style={styles.editorialIcon}><MaterialIcons name="equalizer" size={22} color="#B8F22E" /></View>
          <View style={styles.editorialCopy}><Text style={styles.editorialTitle}>Your next favorite is here</Text><Text style={styles.editorialBody}>Explore the songs India is listening to today.</Text></View>
          <Ionicons name="chevron-forward" size={19} color="#8E8E8E" />
        </View>
      </ScrollView>
      <View style={styles.navigation}>
        <Pressable style={styles.navItem}><Ionicons name="home" size={21} color="#B8F22E" /><Text style={styles.navActive}>Home</Text></Pressable>
        <Pressable style={styles.navItem}><Ionicons name="search-outline" size={21} color="#898989" /><Text style={styles.navText}>Search</Text></Pressable>
        <Pressable style={styles.navItem}><Ionicons name="library-outline" size={21} color="#898989" /><Text style={styles.navText}>Your library</Text></Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#090A09' },
  content: { paddingBottom: 18 },
  header: { marginHorizontal: 22, marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 38, height: 38, borderRadius: 11 },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8 },
  adeline: { fontWeight: '800' },
  musicButton: { width: 42, height: 42, borderRadius: 22, backgroundColor: '#B8F22E', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.78 },
  tagline: { color: '#A7A7A7', fontSize: 14, marginHorizontal: 22, marginTop: 6 },
  sectionTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginHorizontal: 22, marginTop: 30, marginBottom: 13 },
  eyebrow: { color: '#A2A59A', fontSize: 9, letterSpacing: 1.7, fontWeight: '700' },
  sectionTitle: { color: '#F6F6F4', fontSize: 24, fontWeight: '700', letterSpacing: -0.5, marginTop: 4 },
  country: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  countryText: { color: '#B8F22E', fontSize: 9, letterSpacing: 1.2, fontWeight: '700' },
  hero: { height: 278, marginHorizontal: 16, borderRadius: 20, overflow: 'hidden', backgroundColor: '#20221B', justifyContent: 'flex-end' },
  heroShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.56)' },
  heroCopy: { paddingHorizontal: 20, paddingBottom: 20, maxWidth: '82%' },
  trendingPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(10,12,8,0.72)', alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, marginBottom: 11 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#B8F22E' },
  trendingText: { color: '#DAE8C1', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#FFF', fontSize: 25, fontWeight: '800', letterSpacing: -0.6 },
  heroArtist: { color: '#D1D1D1', fontSize: 13, marginTop: 5 },
  playButton: { marginTop: 15, paddingHorizontal: 17, minHeight: 38, borderRadius: 22, backgroundColor: '#B8F22E', alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7 },
  playText: { color: '#111', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  heroIndex: { position: 'absolute', top: 18, right: 17, alignItems: 'flex-end' },
  heroIndexText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  indexRule: { width: 22, height: 2, backgroundColor: '#B8F22E', marginVertical: 5 },
  heroIndexSmall: { color: '#DDD', fontSize: 8, letterSpacing: 0.7 },
  loading: { height: 278, marginHorizontal: 16, borderRadius: 20, backgroundColor: '#161814', alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#B5B5B5', fontSize: 13 },
  rowHeading: { marginHorizontal: 22, marginTop: 26, marginBottom: 14, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  rowTitle: { color: '#F5F5F5', fontSize: 19, fontWeight: '700', marginTop: 3 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingBottom: 2 },
  seeAllText: { color: '#B8F22E', fontSize: 9, letterSpacing: 1, fontWeight: '800' },
  loadingRow: { height: 170, alignItems: 'center', justifyContent: 'center' },
  trackRow: { paddingHorizontal: 18, gap: 12 },
  trackCard: { width: 135 },
  coverWrap: { width: 135, height: 135, borderRadius: 14, overflow: 'hidden', backgroundColor: '#222' },
  cover: { width: '100%', height: '100%' },
  rank: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.68)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  rankText: { color: '#E9E9E9', fontSize: 9, fontWeight: '700' },
  miniPlay: { position: 'absolute', right: 8, bottom: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: '#B8F22E', alignItems: 'center', justifyContent: 'center' },
  trackName: { color: '#F0F0F0', fontSize: 12, fontWeight: '700', marginTop: 8 },
  trackArtist: { color: '#929292', fontSize: 11, marginTop: 3 },
  editorial: { marginHorizontal: 18, marginTop: 24, marginBottom: 10, padding: 14, borderRadius: 16, backgroundColor: '#171916', flexDirection: 'row', alignItems: 'center', gap: 12 },
  editorialIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#25291D' },
  editorialCopy: { flex: 1 },
  editorialTitle: { color: '#F0F0F0', fontSize: 13, fontWeight: '700' },
  editorialBody: { color: '#93958F', fontSize: 11, marginTop: 4 },
  navigation: { minHeight: 66, paddingBottom: 4, paddingHorizontal: 35, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#282828', backgroundColor: '#101110', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  navItem: { alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 70 },
  navActive: { color: '#B8F22E', fontSize: 10, fontWeight: '700' },
  navText: { color: '#898989', fontSize: 10, fontWeight: '500' },
});
