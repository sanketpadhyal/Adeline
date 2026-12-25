import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { FeedAlbum } from './newbieData';
import { detectUserCountry } from './geo';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { searchYouTubeMusicSummary } from '../youtube/search';

type CatalogTrack = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  subtitle?: string;
  artworkUrl: string;
  externalUrl: string;
};

type CatalogAlbum = FeedAlbum & { externalUrl: string };

type CatalogArtist = {
  id: string;
  name: string;
  artworkUrl: string;
  externalUrl: string;
};

type SearchData = { tracks: CatalogTrack[]; albums: CatalogAlbum[]; artists: CatalogArtist[] };
type SearchKind = 'All' | 'Tracks' | 'Albums' | 'Artists';
type RawResult = {
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
  artistViewUrl?: string;
  artistLinkUrl?: string;
  wrapperType?: string;
  collectionType?: string;
};

const SEARCH_CACHE_KEY = '@adeline/catalog-search:';
const SEARCH_KINDS: SearchKind[] = ['All', 'Tracks', 'Albums', 'Artists'];

function isCatalogAlbum(item: CatalogTrack | CatalogAlbum | CatalogArtist): item is CatalogAlbum {
  return 'kindLabel' in item;
}

function isCatalogArtist(item: CatalogTrack | CatalogAlbum | CatalogArtist): item is CatalogArtist {
  return 'name' in item;
}

function imageSize(url: string) {
  return url.replace(/\d+x\d+bb/, '600x600bb');
}

async function readSearchCache(query: string): Promise<SearchData | null> {
  try {
    const raw = await AsyncStorage.getItem(`${SEARCH_CACHE_KEY}${query.toLowerCase()}`);
    return raw ? JSON.parse(raw) as SearchData : null;
  } catch {
    return null;
  }
}

async function writeSearchCache(query: string, data: SearchData) {
  try {
    await AsyncStorage.setItem(`${SEARCH_CACHE_KEY}${query.toLowerCase()}`, JSON.stringify(data));
  } catch {
    return;
  }
}

async function fetchResults(query: string, signal: AbortSignal): Promise<SearchData> {
  const country = await detectUserCountry(signal);
  const entities = ['song', 'album', 'musicArtist'] as const;
  const responses = await Promise.all(entities.map(async entity => {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=${entity}&country=${country}&limit=25`;
    const response = await fetch(url, { signal });
    if (!response.ok) return [] as RawResult[];
    const data: { results?: RawResult[] } = await response.json();
    return data.results ?? [];
  }));
  const tracks = responses[0].flatMap(item => typeof item.trackId === 'number' && item.trackName && item.artistName && item.trackViewUrl
    ? [{ id: `track-${item.trackId}`, title: item.trackName, artistName: item.artistName, artworkUrl: imageSize(item.artworkUrl100 ?? ''), externalUrl: item.trackViewUrl }]
    : []);
  const albums = responses[1].flatMap(item => typeof item.collectionId === 'number' && item.collectionName && item.artistName && item.collectionViewUrl
    ? [{ id: `album-${item.collectionId}`, collectionId: item.collectionId, externalUrl: item.collectionViewUrl, title: item.collectionName, artistName: item.artistName, kindLabel: item.collectionType === 'Album' ? 'Album' as const : 'Single' as const, artworkUrl: imageSize(item.artworkUrl100 ?? '') }]
    : []);
  const artistArtByName = new Map<string, string>();
  for (const t of tracks) {
    const key = t.artistName.toLowerCase();
    if (t.artworkUrl && !artistArtByName.has(key)) artistArtByName.set(key, t.artworkUrl);
  }
  for (const a of albums) {
    const key = a.artistName.toLowerCase();
    if (a.artworkUrl && !artistArtByName.has(key)) artistArtByName.set(key, a.artworkUrl);
  }
  const seenArtistNames = new Set<string>();
  const artists = responses[2].flatMap(item => {
    if (typeof item.artistId !== 'number' || !item.artistName || !(item.artistViewUrl || item.artistLinkUrl)) {
      return [];
    }
    const key = item.artistName.trim().toLowerCase();
    if (seenArtistNames.has(key)) return [];
    seenArtistNames.add(key);
    const artworkUrl = imageSize(item.artworkUrl100 ?? '') || artistArtByName.get(key) || '';
    return [{ id: `artist-${item.artistId}`, name: item.artistName, artworkUrl, externalUrl: item.artistViewUrl ?? item.artistLinkUrl ?? '' }];
  });
  return { tracks, albums, artists };
}

function SearchResultsSkeleton() {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const row = (key: string) => (
    <View key={key} style={styles.skelRow}>
      <View style={styles.skelArt} />
      <View style={styles.skelTextCol}>
        <View style={styles.skelLineLong} />
        <View style={styles.skelLineShort} />
      </View>
    </View>
  );

  return (
    <Animated.View style={[styles.skelWrap, { opacity: pulse }]}>
      <View style={styles.skelHeading} />
      {row('a1')}
      {row('a2')}
      <View style={[styles.skelHeading, { marginTop: 18 }]} />
      {row('b1')}
      {row('b2')}
      {row('b3')}
      {row('b4')}
    </Animated.View>
  );
}

function groupRowRadius(idx: number, total: number) {
  if (total <= 1) return { borderRadius: 20 };
  if (idx === 0) return { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 };
  if (idx === total - 1) return { borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 };
  return { borderRadius: 6 };
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const activeAnim = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(activeAnim, {
      toValue: active ? 1 : 0,
      damping: 16,
      stiffness: 260,
      mass: 0.65,
      useNativeDriver: false,
    }).start();
  }, [active, activeAnim]);

  const springPress = (toValue: number) => {
    Animated.spring(pressAnim, {
      toValue,
      damping: 16,
      stiffness: 300,
      mass: 0.6,
      useNativeDriver: false,
    }).start();
  };

  return (
    <Animated.View
      style={[
        styles.filter,
        {
          borderRadius: Animated.add(
            activeAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 10] }),
            pressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }),
          ),
          backgroundColor: activeAnim.interpolate({
            inputRange: [0, 1],
            outputRange: ['rgba(255,255,255,0.1)', '#FFFFFF'],
          }),
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={onPress}
        onPressIn={() => springPress(1)}
        onPressOut={() => springPress(0)}
        android_ripple={{ color: active ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.18)', borderless: false, foreground: true }}
        style={styles.filterPress}
      >
        <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const DEFAULT_SUGGESTIONS = [
  'Arijit Singh',
  'Karan Aujla',
  'Anirudh Ravichander',
  'Pritam',
  'Shreya Ghoshal',
  'Diljit Dosanjh',
];

async function fetchYTMusicSuggestions(query: string, signal: AbortSignal): Promise<string[]> {
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/music/get_search_suggestions?prettyPrint=false', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20250101.01.00',
            hl: 'en',
            gl: 'IN',
          },
        },
        input: query,
      }),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const items = json?.contents?.[0]?.searchSuggestionsSectionRenderer?.contents;
    if (!Array.isArray(items)) return [];
    const out: string[] = [];
    for (const entry of items) {
      const runs = entry?.searchSuggestionRenderer?.suggestion?.runs;
      if (Array.isArray(runs)) {
        const text = runs.map((r: { text?: string }) => r?.text ?? '').join('').trim();
        if (text) out.push(text);
      }
    }
    return out.slice(0, 6);
  } catch {
    return [];
  }
}

export default function SearchScreen({
  onSelectAlbum,
  onSelectSong,
  onSelectArtist,
  headerNode,
  topInset = 0,
}: {
  onSelectAlbum: (album: FeedAlbum) => void;
  onSelectSong?: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectArtist?: (artist: { id: string; name: string; artworkUrl: string; externalUrl?: string }) => void;
  headerNode?: React.ReactNode;
  topInset?: number;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('All');
  const [data, setData] = useState<SearchData>({ tracks: [], albums: [], artists: [] });
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [ytSuggestions, setYtSuggestions] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const queryRef = useRef(query);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    AsyncStorage.getItem('@adeline/recent-searches')
      .then(value => setRecent(value ? JSON.parse(value) as string[] : []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const normalized = query.trim();
    if (!normalized) {
      setData({ tracks: [], albums: [], artists: [] });
      setYtSuggestions([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void fetchYTMusicSuggestions(normalized, controller.signal).then(list => {
      if (!controller.signal.aborted && list.length > 0) setYtSuggestions(list);
    });
    const timer = setTimeout(() => {
      setLoading(true);
      void readSearchCache(normalized).then(cached => {
        if (cached && !controller.signal.aborted) setData(cached);
        return searchYouTubeMusicSummary(normalized, controller.signal).then(yt => ({
          tracks: yt.tracks,
          albums: yt.albums.map(a => ({ ...a, externalUrl: a.externalUrl ?? '' })),
          artists: yt.artists,
        }));
      }).then(result => {
        if (!controller.signal.aborted) {
          setData(result);
          setSearched(true);
          void writeSearchCache(normalized, result);
          setRecent(current => {
            const next = [normalized, ...current.filter(item => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 8);
            void AsyncStorage.setItem('@adeline/recent-searches', JSON.stringify(next)).catch(() => undefined);
            return next;
          });
        }
      }).catch(() => {
        if (!controller.signal.aborted) setSearched(true);
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 320);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const sections = useMemo(() => {
    const available = [
      { title: 'Tracks', enabled: kind === 'All' || kind === 'Tracks', items: data.tracks },
      { title: 'Albums', enabled: kind === 'All' || kind === 'Albums', items: data.albums },
      { title: 'Artists', enabled: kind === 'All' || kind === 'Artists', items: data.artists },
    ];
    return available.filter(section => section.enabled && section.items.length > 0);
  }, [data, kind]);

  const selectRecent = (value: string) => {
    setQuery(value);
    setSubmitted(true);
  };
  const liveSuggestions = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    if (ytSuggestions.length > 0) return ytSuggestions;
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (s: string) => {
      const k = s.trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        list.push(s.trim());
      }
    };
    add(q);
    for (const a of data.artists.slice(0, 2)) add(a.name);
    for (const t of data.tracks.slice(0, 2)) add(t.title);
    add(`${q} songs`);
    add(`${q} album`);
    return list.slice(0, 5);
  }, [query, ytSuggestions, data.artists, data.tracks]);
  const scrollY = useRef(new Animated.Value(0)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 280,
      easing: Easing.bezier(0.05, 0.7, 0.1, 1),
      useNativeDriver: true,
    }).start();
  }, [enterAnim]);

  useEffect(() => {
    scrollY.setValue(0);
    contentAnim.setValue(0);
    Animated.timing(contentAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.bezier(0.05, 0.7, 0.1, 1),
      useNativeDriver: true,
    }).start();
  }, [query.trim().length > 0, loading, scrollY, contentAnim]);

  const headerTranslateY = scrollY.interpolate({
    inputRange: [0, 64],
    outputRange: [0, -64],
    extrapolate: 'clamp',
  });
  const headerScrimOpacity = scrollY.interpolate({
    inputRange: [8, 56],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const onListScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: true },
  );

  return (
    <View style={styles.screen}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: topInset + 84,
          zIndex: 0,
          opacity: headerScrimOpacity,
        }}
      >
        <LinearGradient
          colors={['#030303', '#030303', 'rgba(3,3,3,0.9)', 'rgba(3,3,3,0)']}
          locations={[0, 0.45, 0.78, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.clipArea,
          {
            marginTop: topInset,
            opacity: enterAnim,
            transform: [{ translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          },
        ]}
      >
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.pinnedHeader,
            headerNode ? { transform: [{ translateY: headerTranslateY }] } : null,
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: headerScrimOpacity }]}
          >
            <LinearGradient
              colors={['#030303', '#030303', 'rgba(3,3,3,0.92)', 'rgba(3,3,3,0)']}
              locations={[0, 0.55, 0.84, 1]}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          {headerNode && <View style={styles.topHeaderSlot}>{headerNode}</View>}
          <View style={styles.searchBar}>
          {submitted && query.trim().length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back to suggestions" onPress={() => setSubmitted(false)} hitSlop={10}>
              <Ionicons name="arrow-back" size={22} color="#141416" />
            </Pressable>
          ) : (
            <MaterialIcons name="search" size={22} color="#141416" />
          )}
          <TextInput
            value={query}
            onChangeText={val => {
              setQuery(val);
              if (!val.trim()) setSubmitted(false);
              else setSubmitted(false);
            }}
            placeholder="Search songs, artists, albums"
            placeholderTextColor="#52525B"
            selectionColor="#141416"
            returnKeyType="search"
            onSubmitEditing={() => {
              const q = queryRef.current.trim();
              if (q) {
                setQuery(q);
                setSubmitted(true);
              }
            }}
            style={styles.input}
            accessibilityLabel="Search music catalog"
          />
          {loading ? <M3LoadingIndicator size={20} color="#141416" /> : query.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setSubmitted(false); }} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color="#52525B" />
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
      {!query.trim() ? (
        <Animated.ScrollView
          contentContainerStyle={styles.emptyContent}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={onListScroll}
          style={{
            opacity: contentAnim,
            transform: [{ translateY: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}
        >
          <Text style={styles.sectionHeading}>
            {recent.length > 0 ? 'Recent searches' : 'Trending searches'}
          </Text>
          {(recent.length > 0 ? recent : DEFAULT_SUGGESTIONS).map((value, idx, arr) => (
            <Pressable
              key={value}
              onPress={() => selectRecent(value)}
              android_ripple={{ color: 'rgba(255,255,255,0.14)', borderless: false, foreground: true }}
              style={[styles.recentRow, groupRowRadius(idx, arr.length)]}
            >
              <Ionicons
                name={recent.length > 0 ? 'time-outline' : 'trending-up-outline'}
                size={20}
                color="#A1A1AA"
              />
              <Text numberOfLines={1} style={styles.recentText}>{value}</Text>
              <Ionicons name="arrow-up-outline" size={18} color="#A1A1AA" />
            </Pressable>
          ))}
        </Animated.ScrollView>
      ) : !submitted ? (
        <Animated.ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.results}
          scrollEventThrottle={16}
          onScroll={onListScroll}
          style={{
            opacity: contentAnim,
            transform: [{ translateY: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}
        >
          <Text style={styles.sectionHeading}>Suggestions</Text>
          {liveSuggestions.map((value, idx, arr) => (
            <Pressable
              key={value}
              onPress={() => selectRecent(value)}
              android_ripple={{ color: 'rgba(255,255,255,0.14)', borderless: false, foreground: true }}
              style={[styles.suggestionRow, groupRowRadius(idx, arr.length)]}
            >
              <View style={styles.suggestionIconWrap}>
                <MaterialIcons name="search" size={18} color="#E4E4E7" />
              </View>
              <Text numberOfLines={1} style={styles.recentText}>{value}</Text>
              <Pressable onPress={() => setQuery(value)} hitSlop={10}>
                <Ionicons name="arrow-up-outline" size={18} color="#A1A1AA" style={{ transform: [{ rotate: '-45deg' }] }} />
              </Pressable>
            </Pressable>
          ))}
          {(data.artists.length > 0 || data.tracks.length > 0) && (
            <>
              <Text style={styles.sectionHeading}>Recommended</Text>
              {data.artists.slice(0, 1).map(artist => (
                <Pressable
                  key={`rec-${artist.id}`}
                  onPress={() => onSelectArtist?.({ id: artist.id, name: artist.name, artworkUrl: artist.artworkUrl, externalUrl: artist.externalUrl })}
                  android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                  style={styles.recommendedCard}
                >
                  {artist.artworkUrl ? (
                    <Image source={{ uri: artist.artworkUrl }} recyclingKey={artist.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={[styles.art, styles.artistArt]} />
                  ) : (
                    <View style={[styles.art, styles.artistArt, styles.artFallback]}>
                      <MaterialIcons name="person" size={24} color="#A1A1AA" />
                    </View>
                  )}
                  <View style={styles.resultMeta}>
                    <Text numberOfLines={1} style={styles.resultTitle}>{artist.name}</Text>
                    <Text numberOfLines={1} style={styles.resultSubtitle}>Artist</Text>
                  </View>
                </Pressable>
              ))}
              {data.tracks.slice(0, 3).map(track => (
                <Pressable
                  key={`rec-${track.id}`}
                  onPress={() => onSelectSong?.({ id: track.id, videoId: track.videoId, name: track.title, artistName: track.artistName, artworkUrl: track.artworkUrl })}
                  android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                  style={styles.recommendedCard}
                >
                  <Image source={{ uri: track.artworkUrl }} recyclingKey={track.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={styles.art} />
                  <View style={styles.resultMeta}>
                    <Text numberOfLines={1} style={styles.resultTitle}>{track.title}</Text>
                    <Text numberOfLines={1} style={styles.resultSubtitle}>{track.subtitle || `Track · ${track.artistName}`}</Text>
                  </View>
                </Pressable>
              ))}
            </>
          )}
        </Animated.ScrollView>
      ) : (
        <Animated.ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.results}
          scrollEventThrottle={16}
          onScroll={onListScroll}
          style={{
            opacity: contentAnim,
            transform: [{ translateY: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersInline}>
            {SEARCH_KINDS.map(item => (
              <FilterChip
                key={item}
                label={item}
                active={kind === item}
                onPress={() => setKind(item)}
              />
            ))}
          </ScrollView>
          {kind === 'All' && (data.artists.length > 0 || data.tracks.length > 0) && (
            <View style={styles.topResultsSection}>
              <Text style={styles.sectionHeading}>Top results</Text>
              <View style={styles.topResultsCard}>
                {data.artists[0]?.artworkUrl ? (
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <Image
                      source={{ uri: data.artists[0].artworkUrl }}
                      contentFit="cover"
                      blurRadius={42}
                      cachePolicy="memory-disk"
                      style={StyleSheet.absoluteFill}
                    />
                    <LinearGradient
                      colors={['rgba(18, 18, 22, 0.56)', 'rgba(14, 14, 18, 0.82)', 'rgba(12, 12, 14, 0.92)']}
                      locations={[0, 0.55, 1]}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                ) : null}
                {data.artists.slice(0, 1).map(artist => (
                  <Pressable
                    key={`top-${artist.id}`}
                    onPress={() => onSelectArtist?.({ id: artist.id, name: artist.name, artworkUrl: artist.artworkUrl, externalUrl: artist.externalUrl })}
                    android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                    style={styles.topResultHeroRow}
                  >
                    {artist.artworkUrl ? (
                      <Image source={{ uri: artist.artworkUrl }} recyclingKey={artist.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={styles.topHeroArt} />
                    ) : (
                      <View style={[styles.topHeroArt, styles.artFallback]}>
                        <MaterialIcons name="person" size={28} color="#A1A1AA" />
                      </View>
                    )}
                    <View style={styles.resultMeta}>
                      <Text numberOfLines={1} style={styles.topHeroTitle}>{artist.name}</Text>
                      <Text numberOfLines={1} style={styles.resultSubtitle}>Artist</Text>
                    </View>
                  </Pressable>
                ))}
                {data.tracks.slice(0, 3).map(track => (
                  <Pressable
                    key={`top-${track.id}`}
                    onPress={() => onSelectSong?.({ id: track.id, videoId: track.videoId, name: track.title, artistName: track.artistName, artworkUrl: track.artworkUrl })}
                    android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                    style={styles.topResultTrackRow}
                  >
                    <Image source={{ uri: track.artworkUrl }} recyclingKey={track.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={styles.art} />
                    <View style={styles.resultMeta}>
                      <Text numberOfLines={1} style={styles.resultTitle}>{track.title}</Text>
                      <Text numberOfLines={1} style={styles.resultSubtitle}>{track.subtitle || track.artistName}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
            {loading && data.tracks.length + data.albums.length + data.artists.length === 0 ? (
              <SearchResultsSkeleton />
            ) : sections.length > 0 ? sections.map(section => (
              <View key={section.title}>
                <Text style={styles.sectionHeading}>{section.title}</Text>
                {section.items.map(item => {
                  const isArtist = isCatalogArtist(item);
                  const isAlbum = isCatalogAlbum(item);
                  const title = isArtist ? item.name : isAlbum ? item.title : item.title;
                  const subtitle = isArtist ? 'Artist' : isAlbum ? `${item.kindLabel} · ${item.artistName}` : (item.subtitle || item.artistName);
                  const artwork = item.artworkUrl;
                  return (
                    <Pressable
                      key={item.id}
                      android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                      onPress={() => {
                        if (isAlbum) {
                          onSelectAlbum(item);
                        } else if (isArtist) {
                          onSelectArtist?.({
                            id: item.id,
                            name: item.name,
                            artworkUrl: item.artworkUrl,
                            externalUrl: item.externalUrl,
                          });
                        } else {
                          onSelectSong?.({
                            id: item.id,
                            videoId: item.videoId,
                            name: item.title,
                            artistName: item.artistName,
                            artworkUrl: item.artworkUrl,
                          });
                        }
                      }}
                      style={({ pressed }) => [styles.resultRow, pressed && styles.pressed]}
                    >
                      {artwork ? (
                        <Image
                          source={{ uri: artwork }}
                          recyclingKey={item.id}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          allowDownscaling
                          transition={0}
                          style={[styles.art, isArtist && styles.artistArt]}
                        />
                      ) : (
                        <View style={[styles.art, isArtist && styles.artistArt, styles.artFallback]}>
                          <MaterialIcons name={isArtist ? 'person' : 'music-note'} size={24} color="#A1A1AA" />
                        </View>
                      )}
                      <View style={styles.resultMeta}>
                        <Text numberOfLines={1} style={styles.resultTitle}>{title}</Text>
                        <Text numberOfLines={1} style={styles.resultSubtitle}>{subtitle}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )) : searched ? <Text style={styles.noResults}>No matches found. Try another search.</Text> : null}
            <Text style={styles.attribution}>Catalog details provided by Apple Music</Text>
          </Animated.ScrollView>
      )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  clipArea: { flex: 1, overflow: 'hidden', zIndex: 2 },
  pinnedHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, paddingBottom: 4 },
  topHeaderSlot: { height: 54, marginTop: -2, justifyContent: 'center' },
  searchBar: { height: 50, marginHorizontal: 18, marginTop: 18, marginBottom: 10, paddingHorizontal: 18, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4F4F5' },
  input: { flex: 1, minWidth: 0, color: '#141416', fontSize: 15.5, fontWeight: '500', paddingVertical: 0 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 146, paddingBottom: 180 },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 17 },
  emptyTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '700', textAlign: 'center' },
  emptyMessage: { color: '#A1A1AA', fontSize: 14, textAlign: 'center', marginTop: 7, marginBottom: 28 },
  filters: { gap: 8, paddingHorizontal: 18, paddingBottom: 14 },
  filtersInline: { gap: 8, paddingTop: 2, paddingBottom: 12 },
  filter: { height: 36, borderRadius: 18, overflow: 'hidden' },
  filterPress: { flex: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  filterActive: { backgroundColor: '#FFFFFF' },
  filterText: { color: '#E4E4E7', fontSize: 13.5, fontWeight: '600' },
  filterTextActive: { color: '#0D0D0F' },
  results: { paddingHorizontal: 18, paddingTop: 146, paddingBottom: 200 },
  sectionHeading: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', letterSpacing: -0.3, marginTop: 14, marginBottom: 10 },
  resultRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, overflow: 'hidden', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.06)' },
  pressed: { opacity: 0.72 },
  art: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#202024' },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  artistArt: { borderRadius: 27 },
  resultMeta: { flex: 1, minWidth: 0 },
  resultTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  resultSubtitle: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 3 },
  loading: { minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: 13 },
  loadingText: { color: 'rgba(255,255,255,0.72)', fontSize: 14 },
  noResults: { color: 'rgba(255,255,255,0.72)', fontSize: 16, textAlign: 'center', paddingTop: 52 },
  attribution: { color: 'rgba(255,255,255,0.48)', fontSize: 11, textAlign: 'center', marginTop: 28 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 52, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.26)', marginBottom: 3 },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 52, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)', marginBottom: 3 },
  suggestionIconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  recommendedCard: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)', marginBottom: 4 },
  topResultsSection: { marginBottom: 6 },
  skelWrap: { paddingTop: 12, gap: 10 },
  skelHeading: { width: 132, height: 22, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)', marginBottom: 4 },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  skelArt: { width: 52, height: 52, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  skelTextCol: { flex: 1, gap: 8 },
  skelLineLong: { width: '78%', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.1)' },
  skelLineShort: { width: '46%', height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.07)' },
  topResultsCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', paddingVertical: 8 },
  topResultHeroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  topHeroArt: { width: 58, height: 58, borderRadius: 14, backgroundColor: '#202024' },
  topHeroTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  topResultTrackRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
  recentText: { color: '#FFFFFF', flex: 1, fontSize: 15 },
});
