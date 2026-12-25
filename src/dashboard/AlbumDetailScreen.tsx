import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FeedAlbum } from './newbieData';
import { detectUserCountry } from './geo';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';

type AlbumTrack = {
  id: number;
  number: number;
  name: string;
  artistName: string;
  duration: string;
  durationMs: number;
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

function formatDuration(milliseconds?: number) {
  if (!milliseconds || milliseconds < 0) return '—';
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatAlbumLength(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60000);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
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
      durationMs: item.trackTimeMillis ?? 0,
      externalUrl: item.trackViewUrl,
    }));
}

export default function AlbumDetailScreen({
  album,
  onClose,
  autoplayFirstTrack = false,
  onAutoplayHandled,
}: {
  album: FeedAlbum | null;
  onClose: () => void;
  autoplayFirstTrack?: boolean;
  onAutoplayHandled?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [displayedAlbum, setDisplayedAlbum] = useState<FeedAlbum | null>(album);
  const [tracks, setTracks] = useState<AlbumTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const didAutoplayRef = useRef<string | null>(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const coverSize = Math.min(width - 76, 320);
  const totalDuration = useMemo(() => tracks.reduce((sum, track) => sum + track.durationMs, 0), [tracks]);

  useEffect(() => {
    if (album) {
      setDisplayedAlbum(album);
      slideAnim.stopAnimation();
      slideAnim.setValue(0);
      Animated.timing(slideAnim, {
        toValue: 1,
        duration: 260,
        easing: Easing.bezier(0.05, 0.7, 0.1, 1),
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!displayedAlbum) return;
    slideAnim.stopAnimation();
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 220,
      easing: Easing.bezier(0.3, 0, 0.8, 0.15),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setDisplayedAlbum(null);
    });
  }, [album, slideAnim]);

  useEffect(() => {
    if (!album) return;
    const controller = new AbortController();
    didAutoplayRef.current = null;
    setSaved(false);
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

  useEffect(() => {
    if (!album || !autoplayFirstTrack || loading || didAutoplayRef.current === album.id) return;
    didAutoplayRef.current = album.id;
    const firstTrack = tracks[0];
    const url = firstTrack?.externalUrl ?? album.externalUrl;
    if (url) void Linking.openURL(url).catch(() => undefined);
    onAutoplayHandled?.();
  }, [album, autoplayFirstTrack, loading, onAutoplayHandled, tracks]);

  const playTrack = (track?: AlbumTrack) => {
    const url = track?.externalUrl ?? album?.externalUrl;
    if (url) void Linking.openURL(url).catch(() => undefined);
  };

  const shareAlbum = () => {
    if (!album) return;
    void Share.share({
      title: album.title,
      message: `${album.title} · ${album.artistName}${album.externalUrl ? `\n${album.externalUrl}` : ''}`,
    });
  };

  const active = album ?? displayedAlbum;
  if (!active) return null;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      pointerEvents={album ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        {
          transform: [
            {
              translateY: slideAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [height, 0],
              }),
            },
          ],
        },
      ]}
    >
          <Image
            source={{ uri: active.artworkUrl }}
            contentFit="cover"
            cachePolicy="memory-disk"
            blurRadius={70}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(53, 25, 22, 0.62)', 'rgba(20, 18, 18, 0.88)', '#080808', '#080808']}
            locations={[0, 0.34, 0.72, 1]}
            style={StyleSheet.absoluteFill}
          />
          <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <View style={styles.header}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to music" onPress={onClose} hitSlop={12} style={styles.headerButton}>
                <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.headerLabel}>ALBUM</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Share album" onPress={shareAlbum} hitSlop={12} style={styles.headerButton}>
                <Ionicons name="ellipsis-vertical" size={21} color="#FFFFFF" />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
              <Image
                source={{ uri: active.artworkUrl }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={180}
                style={[styles.cover, { width: coverSize, height: coverSize }]}
              />
              <Text numberOfLines={2} style={styles.title}>{active.title}</Text>
              <Text numberOfLines={2} style={styles.artist}>{active.artistName}</Text>
              <Text style={styles.metadata}>
                {active.kindLabel} · Apple Music catalog{tracks.length > 0 ? ` · ${tracks.length} songs` : ''}
              </Text>
              {tracks.length > 0 && <Text style={styles.duration}>{formatAlbumLength(totalDuration)}</Text>}
              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={saved ? 'Remove album from saved' : 'Save album'}
                  onPress={() => setSaved(value => !value)}
                  style={[styles.secondaryAction, saved && styles.secondaryActionActive]}
                >
                  <Ionicons name={saved ? 'checkmark' : 'add'} size={23} color={saved ? '#0A0A0A' : '#E7E7E7'} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Share album" onPress={shareAlbum} style={styles.secondaryAction}>
                  <Ionicons name="share-outline" size={21} color="#E7E7E7" />
                </Pressable>
                <View style={styles.actionSpacer} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Shuffle album"
                  onPress={() => {
                    if (tracks.length === 0) return playTrack();
                    playTrack(tracks[Math.floor(Math.random() * tracks.length)]);
                  }}
                  style={styles.secondaryAction}
                >
                  <Ionicons name="shuffle" size={23} color="#E7E7E7" />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Play album" onPress={() => playTrack(tracks[0])} style={styles.playButton}>
                  <Ionicons name="play" size={28} color="#101010" />
                </Pressable>
              </View>
              <View style={styles.trackHeadingRow}>
                <Text style={styles.trackHeading}>Tracks</Text>
                {tracks.length > 0 && <Text style={styles.trackCount}>{tracks.length}</Text>}
              </View>
              {loading ? (
                <View style={styles.loadingState}><M3LoadingIndicator size={36} color="#FFFFFF" /><Text style={styles.message}>Loading album tracks</Text></View>
              ) : tracks.length > 0 ? tracks.map(track => (
                <Pressable
                  key={track.id}
                  accessibilityRole={track.externalUrl ? 'link' : undefined}
                  disabled={!track.externalUrl}
                  onPress={() => playTrack(track)}
                  style={({ pressed }) => [styles.trackRow, pressed && styles.pressed]}
                >
                  <Text style={styles.trackNumber}>{track.number}</Text>
                  <View style={styles.trackInfo}>
                    <Text numberOfLines={1} style={styles.trackName}>{track.name}</Text>
                    <Text numberOfLines={1} style={styles.trackArtist}>{track.artistName}</Text>
                  </View>
                  <Text style={styles.trackDuration}>{track.duration}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`More options for ${track.name}`} hitSlop={8} onPress={() => playTrack(track)}>
                    <Ionicons name="ellipsis-vertical" size={18} color="#A4A4A8" />
                  </Pressable>
                </Pressable>
              )) : (
                <View style={styles.messageState}>
                  <Text style={styles.message}>Track details aren’t available for this album yet.</Text>
                  {active.externalUrl && <Pressable onPress={() => playTrack()} style={styles.catalogButton}><Text style={styles.catalogButtonText}>Open album in Apple Music</Text><Ionicons name="open-outline" size={17} color="#141414" /></Pressable>}
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#080808' },
  safeArea: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  headerButton: { width: 42, height: 42, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 15, 15, 0.34)' },
  headerLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  content: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 140 },
  cover: { alignSelf: 'center', borderRadius: 8, backgroundColor: '#202024', elevation: 10 },
  title: { color: '#FFFFFF', fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.9, marginTop: 24 },
  artist: { color: '#E7E7E7', fontSize: 17, fontWeight: '700', marginTop: 7 },
  metadata: { color: '#A4A4A8', fontSize: 13, marginTop: 10 },
  duration: { color: '#A4A4A8', fontSize: 13, marginTop: 5 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, marginBottom: 24 },
  secondaryAction: { width: 44, height: 44, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  secondaryActionActive: { backgroundColor: '#FFFFFF' },
  actionSpacer: { flex: 1 },
  playButton: { width: 58, height: 58, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  trackHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  trackHeading: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  trackCount: { color: '#A4A4A8', fontSize: 13 },
  trackRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 8 },
  trackNumber: { width: 22, color: '#A4A4A8', fontSize: 14, textAlign: 'center' },
  trackInfo: { flex: 1, minWidth: 0, gap: 4 },
  trackName: { color: '#F5F5F5', fontSize: 16, fontWeight: '600' },
  trackArtist: { color: '#A4A4A8', fontSize: 13 },
  trackDuration: { color: '#A4A4A8', fontSize: 12, marginRight: 4 },
  loadingState: { minHeight: 180, justifyContent: 'center', alignItems: 'center', gap: 12 },
  messageState: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 14 },
  message: { color: '#A4A4A8', fontSize: 14, textAlign: 'center' },
  catalogButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 42, borderRadius: 23, backgroundColor: '#F4F4F5' },
  catalogButtonText: { color: '#141414', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.68 },
});
