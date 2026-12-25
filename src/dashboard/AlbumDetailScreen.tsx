import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import {
  Linking,
  type ImageStyle,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FeedAlbum } from './newbieData';
import { detectUserCountry } from './geo';

type AlbumTrack = {
  id: number;
  number: number;
  name: string;
  artistName: string;
  duration: string;
  externalUrl?: string;
};

type SearchResult = {
  collectionId?: number;
};

type LookupTrack = {
  wrapperType?: string;
  trackId?: number;
  trackNumber?: number;
  trackName?: string;
  artistName?: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
};

const coverStyle: ImageStyle = {
  width: 248,
  height: 248,
  borderRadius: 6,
  alignSelf: 'center',
  backgroundColor: '#202024',
};

function formatDuration(milliseconds?: number) {
  if (!milliseconds || milliseconds < 0) return '—';
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

async function loadAlbumTracks(album: FeedAlbum, signal: AbortSignal): Promise<AlbumTrack[]> {
  const country = await detectUserCountry(signal);
  let collectionId = album.collectionId;

  if (!collectionId) {
    const term = encodeURIComponent(`${album.title} ${album.artistName}`);
    const searchResponse = await fetch(
      `https://itunes.apple.com/search?term=${term}&media=music&entity=album&country=${country}&limit=10`,
      { signal },
    );
    if (searchResponse.ok) {
      const searchData: { results?: SearchResult[] } = await searchResponse.json();
      collectionId = searchData.results?.[0]?.collectionId;
    }
  }

  if (!collectionId) return [];

  const response = await fetch(
    `https://itunes.apple.com/lookup?id=${collectionId}&entity=song&country=${country}&limit=100`,
    { signal },
  );
  if (!response.ok) return [];

  const data: { results?: LookupTrack[] } = await response.json();
  return (data.results ?? [])
    .filter((item): item is LookupTrack & { trackId: number; trackName: string } =>
      item.wrapperType === 'track' && typeof item.trackId === 'number' && typeof item.trackName === 'string',
    )
    .map((item, index) => ({
      id: item.trackId,
      number: item.trackNumber ?? index + 1,
      name: item.trackName,
      artistName: item.artistName ?? album.artistName,
      duration: formatDuration(item.trackTimeMillis),
      externalUrl: item.trackViewUrl,
    }));
}

export default function AlbumDetailScreen({
  album,
  onClose,
}: {
  album: FeedAlbum | null;
  onClose: () => void;
}) {
  const [tracks, setTracks] = useState<AlbumTrack[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!album) return;
    const controller = new AbortController();
    setTracks([]);
    setLoading(true);
    loadAlbumTracks(album, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setTracks(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [album]);

  return (
    <Modal
      visible={album !== null}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {album && (
        <View style={styles.screen}>
          <LinearGradient
            colors={['rgba(75, 67, 59, 0.94)', 'rgba(30, 28, 28, 0.72)', '#030303']}
            locations={[0, 0.44, 1]}
            style={StyleSheet.absoluteFill}
          />
          <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to music"
                onPress={onClose}
                hitSlop={12}
                style={styles.backButton}
              >
                <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.headerLabel}>Album</Text>
              <View style={styles.headerSpace} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
              <Image
                source={{ uri: album.artworkUrl }}
                contentFit="cover"
                cachePolicy="memory-disk"
                style={coverStyle}
              />
              <Text style={styles.title}>{album.title}</Text>
              <Text style={styles.artist}>{album.artistName}</Text>
              <Text style={styles.metadata}>{album.kindLabel} · Adeline catalog</Text>
              {album.externalUrl && (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(album.externalUrl as string)}
                  style={styles.catalogButton}
                >
                  <Text style={styles.catalogButtonText}>Open in Apple Music</Text>
                  <Ionicons name="open-outline" size={18} color="#111111" />
                </Pressable>
              )}
              <View style={styles.trackHeader}>
                <Text style={styles.trackHeading}>Tracks</Text>
                {tracks.length > 0 && <Text style={styles.trackCount}>{tracks.length} songs</Text>}
              </View>
              {loading ? (
                <View style={styles.messageBox}>
                  <Text style={styles.message}>Loading album tracks…</Text>
                </View>
              ) : tracks.length > 0 ? (
                tracks.map(track => (
                  <Pressable
                    key={track.id}
                    accessibilityRole={track.externalUrl ? 'link' : undefined}
                    disabled={!track.externalUrl}
                    onPress={() => track.externalUrl && void Linking.openURL(track.externalUrl)}
                    style={({ pressed }) => [styles.trackRow, pressed && styles.pressed]}
                  >
                    <Text style={styles.trackNumber}>{track.number}</Text>
                    <View style={styles.trackInfo}>
                      <Text numberOfLines={1} style={styles.trackName}>{track.name}</Text>
                      <Text numberOfLines={1} style={styles.trackArtist}>{track.artistName}</Text>
                    </View>
                    <Text style={styles.trackDuration}>{track.duration}</Text>
                  </Pressable>
                ))
              ) : (
                <View style={styles.messageBox}>
                  <Text style={styles.message}>Track details aren’t available for this album yet.</Text>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#030303' },
  safeArea: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerLabel: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  headerSpace: { width: 40 },
  content: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 52 },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.7, marginTop: 24 },
  artist: { color: '#E6E6E8', fontSize: 17, fontWeight: '600', marginTop: 6 },
  metadata: { color: '#A5A5AA', fontSize: 13, marginTop: 8 },
  catalogButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, paddingHorizontal: 16, height: 42, borderRadius: 24, backgroundColor: '#F4F4F5' },
  catalogButtonText: { color: '#111111', fontSize: 14, fontWeight: '700' },
  trackHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 8 },
  trackHeading: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  trackCount: { color: '#A5A5AA', fontSize: 13 },
  trackRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  trackNumber: { width: 22, color: '#A5A5AA', fontSize: 14, textAlign: 'center' },
  trackInfo: { flex: 1, gap: 4 },
  trackName: { color: '#F5F5F5', fontSize: 15, fontWeight: '600' },
  trackArtist: { color: '#A5A5AA', fontSize: 13 },
  trackDuration: { color: '#A5A5AA', fontSize: 13 },
  messageBox: { minHeight: 100, justifyContent: 'center', alignItems: 'center' },
  message: { color: '#A5A5AA', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
