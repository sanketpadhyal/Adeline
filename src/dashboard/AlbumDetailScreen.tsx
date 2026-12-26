import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Linking,
  PanResponder,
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
import type { TrackItem } from '../player/PlayerSheet';
import { detectUserCountry } from './geo';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { toggleLikedAlbum, useUserData } from '../config';
import { fetchYouTubeBrowseTracks } from '../youtube/browse';

function toHdArtworkUrl(url: string): string {
  if (!url) return url;
  return url
    .replace(/=w\d+-h\d+[^&]*/, '=w720-h720-l90-rj')
    .replace('120x120bb', '600x600bb')
    .replace('240x240bb', '600x600bb')
    .replace('300x300bb', '600x600bb');
}

function M3MorphButton({
  size,
  radius,
  pressedRadius,
  backgroundColor,
  rippleColor,
  accessibilityLabel,
  onPress,
  children,
}: {
  size: number;
  radius: number;
  pressedRadius: number;
  backgroundColor: string;
  rippleColor: string;
  accessibilityLabel: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const springTo = (toValue: number) => {
    Animated.spring(anim, {
      toValue,
      damping: 16,
      stiffness: 280,
      mass: 0.65,
      useNativeDriver: false,
    }).start();
  };
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        backgroundColor,
        overflow: 'hidden',
        borderRadius: anim.interpolate({ inputRange: [0, 1], outputRange: [radius, pressedRadius] }),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={() => springTo(1)}
        onPressOut={() => springTo(0)}
        android_ripple={{ color: rippleColor, borderless: false, foreground: true }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function EqualizerBars({ playing }: { playing: boolean }) {
  const b1 = useRef(new Animated.Value(playing ? 0.8 : 0.22)).current;
  const b2 = useRef(new Animated.Value(playing ? 0.45 : 0.22)).current;
  const b3 = useRef(new Animated.Value(playing ? 0.95 : 0.22)).current;
  const b4 = useRef(new Animated.Value(playing ? 0.6 : 0.22)).current;

  useEffect(() => {
    const bars = [b1, b2, b3, b4];
    if (!playing) {
      bars.forEach(b => {
        b.stopAnimation();
        Animated.timing(b, {
          toValue: 0.22,
          duration: 200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start();
      });
      return;
    }
    const specs: Array<[Animated.Value, number, number, number]> = [
      [b1, 0.28, 0.92, 340],
      [b2, 0.35, 1.0, 260],
      [b3, 0.25, 0.86, 390],
      [b4, 0.32, 0.96, 300],
    ];
    const loops = specs.map(([anim, low, high, dur]) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: high, duration: dur, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(anim, { toValue: low, duration: dur, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [playing, b1, b2, b3, b4]);

  return (
    <View style={[styles.eqWrap, { opacity: playing ? 1 : 0.6 }]}>
      {[b1, b2, b3, b4].map((anim, i) => (
        <Animated.View key={i} style={[styles.eqBar, { transform: [{ scaleY: anim }] }]} />
      ))}
    </View>
  );
}

type AlbumTrack = {
  id: number | string;
  videoId?: string;
  artworkUrl?: string;
  number: number;
  name: string;
  artistName: string;
  duration: string;
  durationMs: number;
  externalUrl?: string;
};

function buildQueue(tracks: AlbumTrack[], album: FeedAlbum): TrackItem[] {
  return tracks.map(item => ({
    id: String(item.id),
    videoId: item.videoId,
    title: item.name,
    artistName: item.artistName,
    artworkUrl: item.artworkUrl || album.artworkUrl,
  }));
}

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
  if (album.id.startsWith('UC') || album.id.startsWith('MPREb_')) {
    const ytTracks = await fetchYouTubeBrowseTracks(album.id, album.artistName, album.artworkUrl, signal);
    if (ytTracks.length > 0) {
      return ytTracks.map(t => ({
        id: t.videoId,
        number: t.number,
        name: t.name,
        artistName: t.artistName,
        duration: t.duration || '—',
        durationMs: t.durationMs,
        externalUrl: `https://music.youtube.com/watch?v=${t.videoId}`,
        videoId: t.videoId,
        artworkUrl: t.artworkUrl,
      }));
    }
  }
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
  activeTrackId,
  isPlaying = false,
  isLoading = false,
  onPlayTrack,
  onSelectOptions,
  autoplayFirstTrack = false,
  onAutoplayHandled,
}: {
  album: FeedAlbum | null;
  onClose: () => void;
  activeTrackId?: string;
  isPlaying?: boolean;
  isLoading?: boolean;
  onPlayTrack?: (track: TrackItem, queue: TrackItem[]) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  autoplayFirstTrack?: boolean;
  onAutoplayHandled?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [displayedAlbum, setDisplayedAlbum] = useState<FeedAlbum | null>(album);
  const [tracks, setTracks] = useState<AlbumTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [startingTrack, setStartingTrack] = useState(false);
  const loadedAlbumRef = useRef<string | null>(null);
  const didAutoplayRef = useRef<string | null>(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const headerPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) dragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 140 || g.vy > 0.6) {
            Animated.timing(dragY, {
              toValue: height,
              duration: 180,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }).start(() => {
              setDisplayedAlbum(null);
              onClose();
            });
          } else {
            Animated.spring(dragY, {
              toValue: 0,
              damping: 22,
              stiffness: 300,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragY, {
            toValue: 0,
            damping: 20,
            stiffness: 260,
            useNativeDriver: true,
          }).start();
        },
      }),
    [dragY, onClose],
  );
  const cdSpin = useRef(new Animated.Value(0)).current;
  const isAlbumPlaying = useMemo(
    () => Boolean(isPlaying && activeTrackId && tracks.some(t => String(t.id) === activeTrackId)),
    [isPlaying, activeTrackId, tracks],
  );

  useEffect(() => {
    if (isAlbumPlaying && startingTrack) setStartingTrack(false);
  }, [isAlbumPlaying, startingTrack]);

  useEffect(() => {
    if (!isAlbumPlaying) {
      cdSpin.stopAnimation();
      return;
    }
    cdSpin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(cdSpin, {
        toValue: 1,
        duration: 12000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [isAlbumPlaying, cdSpin]);

  const cdRotate = cdSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const coverSize = Math.min(width - 76, 320);
  const totalDuration = useMemo(() => tracks.reduce((sum, track) => sum + track.durationMs, 0), [tracks]);
  const headerFade = scrollY.interpolate({
    inputRange: [56, 120],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const headerTranslate = scrollY.interpolate({
    inputRange: [56, 120],
    outputRange: [10, 0],
    extrapolate: 'clamp',
  });

  useEffect(() => {
    if (album) {
      setDisplayedAlbum(album);
      slideAnim.stopAnimation();
      slideAnim.setValue(0);
      dragY.setValue(0);
      scrollY.setValue(0);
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
    loadedAlbumRef.current = null;
    didAutoplayRef.current = null;
    setSaved(false);
    setTracks([]);
    setLoading(true);
    loadAlbumTracks(album, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        loadedAlbumRef.current = album.id;
        setTracks(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [album]);

  useEffect(() => {
    if (!album || !autoplayFirstTrack || loading || !tracks.length) return;
    if (loadedAlbumRef.current !== album.id || didAutoplayRef.current === album.id) return;
    didAutoplayRef.current = album.id;
    const queue = buildQueue(tracks, album);
    onPlayTrack?.(queue[0], queue);
    onAutoplayHandled?.();
  }, [album, autoplayFirstTrack, loading, onAutoplayHandled, onPlayTrack, tracks]);

  const playTrack = (track?: AlbumTrack, sourceList = tracks) => {
    const currentAlbum = album ?? displayedAlbum;
    if (!currentAlbum) return;
    if (track && onPlayTrack) {
      const queue = buildQueue(sourceList, currentAlbum);
      const selected = queue.find(item => item.id === String(track.id));
      if (selected) onPlayTrack(selected, queue);
      return;
    }
    const url = track?.externalUrl ?? currentAlbum.externalUrl;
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
  const userData = useUserData();
  const likedAlbum = active ? userData.likedAlbums.some(item => item.id === active.id && item.liked) : false;

  const handleToggleLikeAlbum = () => {
    if (!active) return;
    toggleLikedAlbum({
      id: active.id,
      title: active.title,
      artistName: active.artistName,
      artworkUrl: active.artworkUrl,
      kindLabel: active.kindLabel,
      externalUrl: active.externalUrl,
    });
  };

  if (!active) return null;
  const hdArtworkUrl = toHdArtworkUrl(active.artworkUrl);
  const isArtist = active.id.startsWith('UC') || active.id.startsWith('artist-') || active.id.startsWith('itunes-artist-');
  const showArtistName = active.title.trim().toLowerCase() !== active.artistName.trim().toLowerCase();
  const showDuration = totalDuration >= 30000 && tracks.every(track => track.durationMs > 0);

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      pointerEvents={album ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        {
          zIndex: 30,
          elevation: 30,
          transform: [
            {
              translateY: Animated.add(
                slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [height, 0],
                }),
                dragY,
              ),
            },
          ],
        },
      ]}
    >
          <Image
            source={{ uri: hdArtworkUrl }}
            contentFit="cover"
            cachePolicy="memory-disk"
            blurRadius={22}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(0, 0, 0, 0.22)', 'rgba(0, 0, 0, 0.54)', 'rgba(8, 8, 8, 0.9)', '#080808']}
            locations={[0, 0.36, 0.72, 1]}
            style={StyleSheet.absoluteFill}
          />
          <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <View {...headerPan.panHandlers} style={styles.headerWrap}>
              <View style={styles.header}>
                <Pressable accessibilityRole="button" accessibilityLabel="Close album" onPress={onClose} hitSlop={12} style={styles.headerButton}>
                  <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
                </Pressable>
                <Animated.View
                  style={[
                    styles.headerMeta,
                    { opacity: headerFade, transform: [{ translateY: headerTranslate }] },
                  ]}
                >
                  <Image
                    source={{ uri: active.artworkUrl }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.headerThumb}
                  />
                  <Text numberOfLines={1} style={styles.headerTitle}>
                    {active.title}
                  </Text>
                </Animated.View>
                <View style={styles.headerSpacer} />
              </View>
            </View>
            <Animated.ScrollView
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                { useNativeDriver: true },
              )}
              contentContainerStyle={styles.content}
            >
              <View style={styles.radioHero}>
                <Animated.View style={[styles.radioArtworkWrap, { transform: [{ rotate: cdRotate }] }]}>
                  <Image
                    source={{ uri: hdArtworkUrl }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={180}
                    style={styles.radioArtwork}
                  />
                  <View pointerEvents="none" style={styles.discEdge} />
                  <View pointerEvents="none" style={styles.cdRing} />
                  <View pointerEvents="none" style={styles.cdHole} />
                </Animated.View>
                <Text style={styles.albumEyebrow}>{isArtist ? 'ARTIST' : active.kindLabel.toUpperCase()}</Text>
                <Text numberOfLines={2} style={styles.title}>{active.title}</Text>
                {showArtistName && <Text numberOfLines={1} style={styles.artist}>{active.artistName}</Text>}
                {tracks.length > 0 && (
                  <Text numberOfLines={1} style={styles.metadata}>
                    {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
                    {showDuration && '  ·  ' + formatAlbumLength(totalDuration)}
                  </Text>
                )}
              </View>
              <View style={styles.actionRow}>
                <M3MorphButton
                  size={44}
                  radius={likedAlbum ? 13 : 22}
                  pressedRadius={13}
                  backgroundColor={likedAlbum ? '#FFFFFF' : 'rgba(255,255,255,0.12)'}
                  rippleColor="rgba(255,255,255,0.22)"
                  accessibilityLabel={likedAlbum ? 'Unlike album' : 'Like album'}
                  onPress={handleToggleLikeAlbum}
                >
                  <Ionicons name={likedAlbum ? 'heart' : 'heart-outline'} size={22} color={likedAlbum ? '#0A0A0A' : '#E7E7E7'} />
                </M3MorphButton>
                <M3MorphButton
                  size={44}
                  radius={22}
                  pressedRadius={13}
                  backgroundColor="rgba(255,255,255,0.12)"
                  rippleColor="rgba(255,255,255,0.22)"
                  accessibilityLabel="Share album"
                  onPress={shareAlbum}
                >
                  <Ionicons name="share-outline" size={21} color="#E7E7E7" />
                </M3MorphButton>
                <View style={styles.actionSpacer} />
                <M3MorphButton
                  size={44}
                  radius={22}
                  pressedRadius={13}
                  backgroundColor="rgba(255,255,255,0.12)"
                  rippleColor="rgba(255,255,255,0.22)"
                  accessibilityLabel="Shuffle album"
                  onPress={() => {
                    setStartingTrack(true);
                    if (tracks.length === 0) return playTrack();
                    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
                    playTrack(shuffled[0], shuffled);
                  }}
                >
                  <Ionicons name="shuffle" size={23} color="#E7E7E7" />
                </M3MorphButton>
                <M3MorphButton
                  size={58}
                  radius={isAlbumPlaying ? 16 : 29}
                  pressedRadius={18}
                  backgroundColor="#FFFFFF"
                  rippleColor="rgba(16,16,16,0.18)"
                  accessibilityLabel={isLoading ? 'Loading album' : isAlbumPlaying ? 'Playing album' : 'Play album'}
                  onPress={() => {
                    if (!isAlbumPlaying) setStartingTrack(true);
                    playTrack(tracks[0]);
                  }}
                >
                  {isLoading || (startingTrack && !isAlbumPlaying) ? (
                    <M3LoadingIndicator size={26} color="#101010" />
                  ) : (
                    <Ionicons name={isAlbumPlaying ? 'pause' : 'play'} size={28} color="#101010" />
                  )}
                </M3MorphButton>
              </View>
              <View style={styles.trackHeadingRow}>
                <Text style={styles.trackHeading}>{isArtist ? 'Top songs' : 'Tracks'}</Text>
                <View style={styles.headingRule} />
                {tracks.length > 0 && <Text style={styles.trackCount}>{tracks.length}</Text>}
              </View>
              {loading ? (
                <View style={styles.loadingState}><M3LoadingIndicator size={36} color="#FFFFFF" /><Text style={styles.message}>Loading album tracks</Text></View>
              ) : tracks.length > 0 ? tracks.map(track => {
                const isCurrent = activeTrackId === String(track.id);
                return (
                <Pressable
                  key={track.id}
                  accessibilityRole="button"
                  onPress={() => playTrack(track)}
                  style={({ pressed }) => [styles.trackRow, isCurrent && styles.trackRowActive, pressed && styles.pressed]}
                >
                  {isArtist && track.artworkUrl && !isCurrent ? (
                    <Image source={{ uri: track.artworkUrl }} contentFit="cover" style={styles.trackArt} />
                  ) : isCurrent ? (
                    <EqualizerBars playing={isPlaying} />
                  ) : (
                    <Text style={styles.trackNumber}>{track.number}</Text>
                  )}
                  <View style={styles.trackInfo}>
                    <Text numberOfLines={1} style={[styles.trackName, isCurrent && styles.trackNameActive]}>{track.name}</Text>
                    <Text numberOfLines={1} style={styles.trackArtist}>{track.artistName}</Text>
                  </View>
                  {track.durationMs > 0 && <Text style={styles.trackDuration}>{track.duration}</Text>}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`More options for ${track.name}`}
                    hitSlop={8}
                    onPress={() => onSelectOptions?.({
                      id: String(track.id),
                      name: track.name,
                      artistName: track.artistName,
                      artworkUrl: hdArtworkUrl,
                    })}
                  >
                    <Ionicons name="ellipsis-vertical" size={18} color="#A4A4A8" />
                  </Pressable>
                </Pressable>
                );
              }) : (
                <View style={styles.messageState}>
                  <Text style={styles.message}>Track details aren’t available for this album yet.</Text>
                  {active.externalUrl && <Pressable onPress={() => playTrack()} style={styles.catalogButton}><Text style={styles.catalogButtonText}>Open album in Apple Music</Text><Ionicons name="open-outline" size={17} color="#141414" /></Pressable>}
                </View>
              )}
            </Animated.ScrollView>
          </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#080808' },
  safeArea: { flex: 1 },
  headerWrap: { position: 'relative', zIndex: 10, overflow: 'hidden' },
  headerBg: { overflow: 'hidden' },
  headerScrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8, 8, 8, 0.58)' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, gap: 10 },
  headerMeta: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerThumb: { width: 32, height: 32, borderRadius: 6, backgroundColor: '#202024' },
  headerTitle: { flex: 1, color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  headerButton: { width: 42, height: 42, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 15, 15, 0.34)' },
  headerSpacer: { width: 42, height: 42 },
  content: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 210 },
  radioHero: { paddingTop: 8, paddingBottom: 6, alignItems: 'center', gap: 5 },
  radioArtworkWrap: {
    alignSelf: 'center',
    width: 196,
    height: 196,
    borderRadius: 98,
    overflow: 'hidden',
    backgroundColor: '#202024',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioArtwork: { width: '100%', height: '100%' },
  discEdge: { position: 'absolute', inset: 5, borderWidth: 1, borderRadius: 98, borderColor: 'rgba(255,255,255,0.19)' },
  cdRing: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  cdHole: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#141416',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  albumEyebrow: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    textAlign: 'center',
    marginBottom: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  artist: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 1,
  },
  metadata: {
    color: 'rgba(255,255,255,0.74)',
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
    textAlign: 'center',
    marginTop: 2,
  },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, marginBottom: 20 },
  actionSpacer: { flex: 1 },
  trackHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  trackHeading: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  headingRule: { flex: 1, marginHorizontal: 14, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.22)' },
  trackCount: { fontVariant: ['tabular-nums'], color: '#BDBDC3', fontSize: 13, fontWeight: '600' },
  trackArt: { width: 46, height: 46, borderRadius: 10 },
  trackRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 8, borderRadius: 10, paddingHorizontal: 4 },
  trackRowActive: { backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  eqWrap: { width: 22, height: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2.5 },
  eqBar: { width: 2.5, height: 15, borderRadius: 2, backgroundColor: '#FFFFFF' },
  trackNumber: { width: 22, color: '#A4A4A8', fontSize: 14, textAlign: 'center' },
  trackInfo: { flex: 1, minWidth: 0, gap: 4 },
  trackName: { color: '#F5F5F5', fontSize: 16, fontWeight: '600' },
  trackNameActive: { color: '#FFFFFF', fontWeight: '700' },
  trackArtist: { color: '#A4A4A8', fontSize: 13 },
  trackDuration: { color: '#A4A4A8', fontSize: 12, marginRight: 4 },
  loadingState: { minHeight: 180, justifyContent: 'center', alignItems: 'center', gap: 12 },
  messageState: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 14 },
  message: { color: '#A4A4A8', fontSize: 14, textAlign: 'center' },
  catalogButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 42, borderRadius: 23, backgroundColor: '#F4F4F5' },
  catalogButtonText: { color: '#141414', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.68 },
});
