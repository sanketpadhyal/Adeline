import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { recordSearchQuery } from '../config';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { FeedAlbum } from './newbieData';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { getYouTubeMusicSearchSuggestions, searchYouTubeMusicAll, searchYouTubeMusicSummary, type YTSearchFilter } from '../youtube/search';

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

type SearchData = { tracks: CatalogTrack[]; videos: CatalogTrack[]; albums: CatalogAlbum[]; artists: CatalogArtist[] };
type SearchKind = 'All' | 'Songs' | 'Videos' | 'Albums' | 'Artists';
type SearchSuggestions = { queries: string[]; tracks: CatalogTrack[]; albums: CatalogAlbum[]; artists: CatalogArtist[] };

const SEARCH_CACHE_KEY = '@adeline/catalog-search:';
const SEARCH_KINDS: SearchKind[] = ['All', 'Songs', 'Videos', 'Albums', 'Artists'];
const EMPTY_SEARCH_DATA: SearchData = { tracks: [], videos: [], albums: [], artists: [] };
const EMPTY_SUGGESTIONS: SearchSuggestions = { queries: [], tracks: [], albums: [], artists: [] };

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => {
    if (!item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function normalizeSearchData(data: Partial<SearchData>): SearchData {
  return {
    tracks: uniqueById(data.tracks ?? []),
    videos: uniqueById(data.videos ?? []),
    albums: uniqueById(data.albums ?? []),
    artists: uniqueById(data.artists ?? []),
  };
}

function isCatalogAlbum(item: CatalogTrack | CatalogAlbum | CatalogArtist): item is CatalogAlbum {
  return 'kindLabel' in item;
}

function isCatalogArtist(item: CatalogTrack | CatalogAlbum | CatalogArtist): item is CatalogArtist {
  return 'name' in item;
}

async function readSearchCache(query: string, kind: SearchKind): Promise<SearchData | null> {
  try {
    const key = `${SEARCH_CACHE_KEY}${query.toLowerCase()}:${kind.toLowerCase()}`;
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) as SearchData : null;
  } catch {
    return null;
  }
}

async function writeSearchCache(query: string, kind: SearchKind, data: SearchData) {
  try {
    await AsyncStorage.setItem(`${SEARCH_CACHE_KEY}${query.toLowerCase()}:${kind.toLowerCase()}`, JSON.stringify(data));
  } catch {
    return;
  }
}

function SearchResultsLoading() {
  return (
    <View style={styles.searchLoading}>
      <M3LoadingIndicator size={46} color="#FFFFFF" />
    </View>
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
      useNativeDriver: true,
    }).start();
  }, [active, activeAnim]);

  const springPress = (toValue: number) => {
    Animated.spring(pressAnim, {
      toValue,
      damping: 16,
      stiffness: 300,
      mass: 0.6,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      style={[
        styles.filter,
        {
          transform: [{ scale: pressAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }],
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
        style={[styles.filterPress, active && styles.filterActive]}
      >
        <Animated.Text style={[styles.filterText, { opacity: activeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }, active && styles.filterTextActive]}>{label}</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

export default function SearchScreen({
  onSelectAlbum,
  onSelectSong,
  onSelectArtist,
  headerNode,
  topInset = 0,
  onArtworkChange,
}: {
  onSelectAlbum: (album: FeedAlbum) => void;
  onSelectSong?: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectArtist?: (artist: { id: string; name: string; artworkUrl: string; externalUrl?: string }) => void;
  headerNode?: React.ReactNode;
  topInset?: number;
  onArtworkChange?: (url: string | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('All');
  const [data, setData] = useState<SearchData>(EMPTY_SEARCH_DATA);
  const [suggestionData, setSuggestionData] = useState<SearchSuggestions>(EMPTY_SUGGESTIONS);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [ytSuggestions, setYtSuggestions] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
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
    if (!normalized) return;
    const controller = new AbortController();
    if (!submitted) {
      if (normalized.length < 2) return () => controller.abort();
      const suggestionsTimer = setTimeout(() => {
        setLoading(true);
        void getYouTubeMusicSearchSuggestions(normalized, controller.signal)
          .then(result => {
            if (!controller.signal.aborted) {
              setYtSuggestions(result.queries);
              setSuggestionData({
                queries: result.queries,
                tracks: result.recommendedTracks,
                albums: result.recommendedAlbums.map(album => ({ ...album, externalUrl: album.externalUrl ?? '' })),
                artists: result.recommendedArtists,
              });
            }
          })
          .catch(() => undefined)
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      }, 180);
      return () => {
        clearTimeout(suggestionsTimer);
        controller.abort();
      };
    }

    const timer = setTimeout(() => {
      let cachedData: SearchData | null = null;
      const searchFilter: YTSearchFilter | undefined = kind === 'Songs'
        ? 'song'
        : kind === 'Videos'
          ? 'video'
          : kind === 'Albums'
            ? 'album'
            : kind === 'Artists'
              ? 'artist'
              : undefined;
      void readSearchCache(normalized, kind).then(cached => {
        if (cached && !controller.signal.aborted) {
          cachedData = normalizeSearchData(cached);
          setData(cachedData);
        }
        if (kind === 'All') {
          return searchYouTubeMusicAll(normalized, controller.signal).then(yt => ({
            tracks: yt.tracks,
            videos: yt.videos,
            albums: yt.albums.map(a => ({ ...a, externalUrl: a.externalUrl ?? '' })),
            artists: yt.artists,
          }));
        }
        return searchYouTubeMusicSummary(normalized, controller.signal, searchFilter).then(yt => ({
          tracks: kind === 'Videos' ? [] : yt.tracks,
          videos: kind === 'Videos' ? yt.tracks : [],
          albums: yt.albums.map(a => ({ ...a, externalUrl: a.externalUrl ?? '' })),
          artists: yt.artists,
        }));
      }).catch(async () => {
        if (controller.signal.aborted) throw new Error('aborted');
        if (cachedData) return cachedData;
        const country = 'IN';
        const entity = kind === 'Albums' ? 'album' : kind === 'Artists' ? 'musicArtist' : 'song';
        const [songRes, albumRes] = await Promise.all([
          kind === 'Albums'
            ? Promise.resolve({ results: [] as Array<Record<string, unknown>> })
            : fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(normalized)}&entity=${entity}&limit=25&country=${country}`, { signal: controller.signal }).then(r => r.json()).catch(() => ({ results: [] })),
          kind === 'Songs' || kind === 'Videos'
            ? Promise.resolve({ results: [] as Array<Record<string, unknown>> })
            : fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(normalized)}&entity=album&limit=16&country=${country}`, { signal: controller.signal }).then(r => r.json()).catch(() => ({ results: [] })),
        ]);
        const songItems: Array<Record<string, unknown>> = Array.isArray(songRes?.results) ? songRes.results : [];
        const albumItems: Array<Record<string, unknown>> = Array.isArray(albumRes?.results) ? albumRes.results : [];
        const tracks = kind === 'Videos' || kind === 'Albums' ? [] : songItems
          .filter(item => typeof item.trackName === 'string' && typeof item.artworkUrl100 === 'string')
          .map(item => ({
            id: `itunes-${String(item.trackId ?? item.trackName)}`,
            videoId: '',
            title: String(item.trackName),
            artistName: String(item.artistName ?? ''),
            subtitle: String(item.artistName ?? ''),
            artworkUrl: String(item.artworkUrl100).replace('100x100bb', '240x240bb'),
            externalUrl: String(item.trackViewUrl ?? ''),
          }));
        const albums = kind === 'Songs' || kind === 'Videos' ? [] : albumItems
          .filter(item => typeof item.collectionName === 'string' && typeof item.artworkUrl100 === 'string')
          .map(item => ({
            id: `itunes-album-${String(item.collectionId ?? item.collectionName)}`,
            title: String(item.collectionName),
            artistName: String(item.artistName ?? ''),
            artworkUrl: String(item.artworkUrl100).replace('100x100bb', '240x240bb'),
            kindLabel: (item.collectionType === 'Single' ? 'Single' : 'Album') as 'Album' | 'Single',
            externalUrl: String(item.collectionViewUrl ?? ''),
          }));
        const seenArtists = new Set<string>();
        const artists: SearchData['artists'] = [];
        for (const item of [...songItems, ...albumItems]) {
          const name = typeof item.artistName === 'string' ? item.artistName.trim() : '';
          const art = typeof item.artworkUrl100 === 'string' ? item.artworkUrl100.replace('100x100bb', '240x240bb') : '';
          const key = name.toLowerCase();
          if (!name || !art || seenArtists.has(key)) continue;
          seenArtists.add(key);
          artists.push({
            id: `itunes-artist-${String(item.artistId ?? key)}`,
            name,
            artworkUrl: art,
            externalUrl: String(item.artistViewUrl ?? ''),
          });
          if (artists.length >= 10) break;
        }
        if (tracks.length === 0 && albums.length === 0 && artists.length === 0) throw new Error('Search unavailable');
        return { tracks, videos: [], albums, artists };
      }).then(result => {
        if (!controller.signal.aborted) {
          setData(normalizeSearchData(result));
          setSearched(true);
          setSearchFailed(false);
          void writeSearchCache(normalized, kind, result);
          recordSearchQuery(normalized);
          setRecent(current => {
            const next = [normalized, ...current.filter(item => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 8);
            void AsyncStorage.setItem('@adeline/recent-searches', JSON.stringify(next)).catch(() => undefined);
            return next;
          });
        }
      }).catch(() => {
        if (!controller.signal.aborted) {
          setSearched(true);
          setSearchFailed(true);
        }
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 320);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, submitted, kind, searchRevision]);

  const resetResults = () => {
    setData(EMPTY_SEARCH_DATA);
    setSuggestionData(EMPTY_SUGGESTIONS);
    setYtSuggestions([]);
    setSearched(false);
    setSearchFailed(false);
  };

  const selectRecent = (value: string) => {
    Keyboard.dismiss();
    setQuery(value);
    setKind('All');
    resetResults();
    setLoading(true);
    setSubmitted(true);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setKind('All');
    setSubmitted(false);
    resetResults();
    setLoading(false);
  };

  const handleFilterChange = (value: SearchKind) => {
    if (value === kind) return;
    setKind(value);
    setData(EMPTY_SEARCH_DATA);
    setSearched(false);
    setSearchFailed(false);
    setLoading(true);
  };

  const sections = useMemo(() => {
    const available = [
      { title: 'Songs', enabled: kind === 'All' || kind === 'Songs', items: data.tracks },
      { title: 'Videos', enabled: kind === 'All' || kind === 'Videos', items: data.videos },
      { title: 'Albums', enabled: kind === 'All' || kind === 'Albums', items: data.albums },
      { title: 'Artists', enabled: kind === 'All' || kind === 'Artists', items: data.artists },
    ];
    return available.filter(section => section.enabled && section.items.length > 0);
  }, [data, kind]);

  const topArtist = useMemo(() => {
    if (data.artists[0]) return { artist: data.artists[0], isCatalogArtist: true, track: undefined };
    const track = data.tracks[0] ?? data.videos[0];
    if (track) {
      return {
        artist: {
          id: `search-artist-${track.artistName.toLowerCase()}`,
          name: track.artistName || 'Top match',
          artworkUrl: track.artworkUrl,
          externalUrl: '',
        },
        isCatalogArtist: false,
        track,
      };
    }
    const album = data.albums[0];
    if (album) {
      return {
        artist: {
          id: `search-artist-${album.artistName.toLowerCase()}`,
          name: album.artistName || 'Top match',
          artworkUrl: album.artworkUrl,
          externalUrl: album.externalUrl,
        },
        isCatalogArtist: false,
        track: undefined,
      };
    }
    return null;
  }, [data]);

  const topTracks = useMemo(() => [...data.tracks, ...data.videos].slice(0, 3), [data]);

  useEffect(() => {
    const artwork = data.artists[0]?.artworkUrl || data.albums[0]?.artworkUrl || data.tracks[0]?.artworkUrl || data.videos[0]?.artworkUrl || null;
    onArtworkChange?.(artwork);
  }, [data, onArtworkChange]);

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
    for (const a of suggestionData.artists.slice(0, 2)) add(a.name);
    for (const t of suggestionData.tracks.slice(0, 2)) add(t.title);
    add(`${q} songs`);
    add(`${q} album`);
    return list.slice(0, 5);
  }, [query, ytSuggestions, suggestionData.artists, suggestionData.tracks]);
  const scrollY = useRef(new Animated.Value(0)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(1)).current;
  const hasActiveQuery = query.trim().length > 0;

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
  }, [hasActiveQuery, scrollY, contentAnim]);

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
          colors={['#030303', '#030303', 'rgba(3,3,3,0.92)', 'rgba(3,3,3,0)']}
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
            <Pressable accessibilityRole="button" accessibilityLabel="Back to suggestions" onPress={() => {
              setSubmitted(false);
              setData(EMPTY_SEARCH_DATA);
              setSearched(false);
              setSearchFailed(false);
              setLoading(false);
            }} hitSlop={10}>
              <Ionicons name="arrow-back" size={22} color="#F5F5F5" />
            </Pressable>
          ) : (
            <MaterialIcons name="search" size={22} color="#F5F5F5" />
          )}
          <TextInput
            value={query}
            onChangeText={handleQueryChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search songs, artists, albums"
            placeholderTextColor="#A1A1AA"
            selectionColor="#B8F22E"
            returnKeyType="search"
            onSubmitEditing={() => {
              const q = queryRef.current.trim();
              if (q) selectRecent(q);
            }}
            style={styles.input}
            accessibilityLabel="Search music catalog"
          />
          {loading ? <M3LoadingIndicator size={20} color="#FFFFFF" /> : query.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => handleQueryChange('')} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color="#A1A1AA" />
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
          {recent.length > 0 ? (
            <>
              <Text style={styles.sectionHeading}>Recent searches</Text>
              {recent.map((value, idx, arr) => (
                <Pressable
                  key={value}
                  onPress={() => selectRecent(value)}
                  android_ripple={{ color: 'rgba(255,255,255,0.14)', borderless: false, foreground: true }}
                  style={[styles.recentRow, groupRowRadius(idx, arr.length)]}
                >
                  <Ionicons name="time-outline" size={20} color="#A1A1AA" />
                  <Text numberOfLines={1} style={styles.recentText}>{value}</Text>
                  <Ionicons name="arrow-up-outline" size={18} color="#A1A1AA" />
                </Pressable>
              ))}
            </>
          ) : !focused ? (
            <View style={styles.startTyping}>
              <Text style={styles.startTypingText}>Start typing to search music</Text>
            </View>
          ) : null}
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
          {(suggestionData.artists.length > 0 || suggestionData.tracks.length > 0 || suggestionData.albums.length > 0) && (
            <>
              <Text style={styles.sectionHeading}>Recommended</Text>
              {suggestionData.artists.slice(0, 2).map(artist => (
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
              {suggestionData.tracks.slice(0, 4).map(track => (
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
              {suggestionData.albums.slice(0, 2).map(album => (
                <Pressable
                  key={`rec-${album.id}`}
                  onPress={() => onSelectAlbum(album)}
                  android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                  style={styles.recommendedCard}
                >
                  <Image source={{ uri: album.artworkUrl }} recyclingKey={album.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={styles.art} />
                  <View style={styles.resultMeta}>
                    <Text numberOfLines={1} style={styles.resultTitle}>{album.title}</Text>
                    <Text numberOfLines={1} style={styles.resultSubtitle}>{album.kindLabel} · {album.artistName}</Text>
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
                onPress={() => handleFilterChange(item)}
              />
            ))}
          </ScrollView>
          {kind === 'All' && topArtist && (
            <View style={styles.topResultsSection}>
              <Text style={styles.sectionHeading}>Top results</Text>
              <View style={styles.topResultsCard}>
                {topArtist.artist.artworkUrl ? (
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <Image
                      source={{ uri: topArtist.artist.artworkUrl }}
                      contentFit="cover"
                      blurRadius={42}
                      cachePolicy="memory-disk"
                      style={StyleSheet.absoluteFill}
                    />
                    <LinearGradient
                      colors={['rgba(28, 28, 28, 0.52)', 'rgba(12, 12, 12, 0.86)', 'rgba(3, 3, 3, 0.96)']}
                      locations={[0, 0.55, 1]}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                ) : null}
                <Pressable
                  key={`top-${topArtist.artist.id}`}
                  onPress={() => {
                    if (topArtist.isCatalogArtist) {
                      onSelectArtist?.({
                        id: topArtist.artist.id,
                        name: topArtist.artist.name,
                        artworkUrl: topArtist.artist.artworkUrl,
                        externalUrl: topArtist.artist.externalUrl,
                      });
                    } else if (topArtist.track) {
                      onSelectSong?.({
                        id: topArtist.track.id,
                        videoId: topArtist.track.videoId,
                        name: topArtist.track.title,
                        artistName: topArtist.track.artistName,
                        artworkUrl: topArtist.track.artworkUrl,
                      });
                    }
                  }}
                  android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false, foreground: true }}
                  style={styles.topResultHeroRow}
                >
                  {topArtist.artist.artworkUrl ? (
                    <Image source={{ uri: topArtist.artist.artworkUrl }} recyclingKey={topArtist.artist.id} contentFit="cover" cachePolicy="memory-disk" allowDownscaling transition={0} style={styles.topHeroArt} />
                  ) : (
                    <View style={[styles.topHeroArt, styles.artFallback]}>
                      <MaterialIcons name="person" size={28} color="#A1A1AA" />
                    </View>
                  )}
                  <View style={styles.resultMeta}>
                    <Text numberOfLines={1} style={styles.topHeroTitle}>{topArtist.artist.name}</Text>
                    <Text numberOfLines={1} style={styles.resultSubtitle}>{topArtist.isCatalogArtist ? 'Artist' : 'Top match'}</Text>
                  </View>
                </Pressable>
                {topTracks.map(track => (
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
            {loading && data.tracks.length + data.videos.length + data.albums.length + data.artists.length === 0 ? (
              <SearchResultsLoading />
            ) : searchFailed ? (
              <Pressable style={styles.searchError} onPress={() => setSearchRevision(current => current + 1)}>
                <Text style={styles.searchErrorTitle}>Couldn’t load search results</Text>
                <Text style={styles.searchErrorAction}>Tap to retry</Text>
              </Pressable>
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
  searchBar: { height: 54, marginHorizontal: 18, marginTop: 18, marginBottom: 10, paddingHorizontal: 18, borderRadius: 27, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(28,28,28,0.96)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  input: { flex: 1, minWidth: 0, color: '#F5F5F5', fontSize: 16, fontWeight: '500', paddingVertical: 0 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 146, paddingBottom: 180 },
  startTyping: { flex: 1, minHeight: 360, alignItems: 'center', justifyContent: 'center' },
  startTypingText: { color: '#D4D4D8', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 17 },
  emptyTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '700', textAlign: 'center' },
  emptyMessage: { color: '#A1A1AA', fontSize: 14, textAlign: 'center', marginTop: 7, marginBottom: 28 },
  filters: { gap: 8, paddingHorizontal: 18, paddingBottom: 14 },
  filtersInline: { gap: 8, paddingTop: 2, paddingBottom: 12 },
  filter: { height: 36, borderRadius: 18, overflow: 'hidden' },
  filterPress: { flex: 1, borderRadius: 18, overflow: 'hidden', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.09)' },
  filterActive: { backgroundColor: '#FFFFFF' },
  filterText: { color: '#F5F5F5', fontSize: 14, fontWeight: '600' },
  filterTextActive: { color: '#111111' },
  results: { paddingHorizontal: 18, paddingTop: 146, paddingBottom: 200 },
  sectionHeading: { color: '#F5F5F5', fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginTop: 14, marginBottom: 10 },
  resultRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, overflow: 'hidden', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  pressed: { opacity: 0.72 },
  art: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#1C1C1C' },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  artistArt: { borderRadius: 27 },
  resultMeta: { flex: 1, minWidth: 0 },
  resultTitle: { color: '#F5F5F5', fontSize: 16, fontWeight: '700' },
  resultSubtitle: { color: '#A1A1AA', fontSize: 13, marginTop: 3 },
  searchLoading: { minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  noResults: { color: '#A1A1AA', fontSize: 16, textAlign: 'center', paddingTop: 52 },
  searchError: { alignItems: 'center', paddingTop: 44, paddingHorizontal: 12, gap: 8 },
  searchErrorTitle: { color: '#F5F5F5', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  searchErrorAction: { color: '#B8F22E', fontSize: 14, fontWeight: '600' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: 'rgba(28,28,28,0.92)', marginBottom: 3 },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: 'rgba(28,28,28,0.92)', marginBottom: 3 },
  suggestionIconWrap: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  recommendedCard: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 10, minHeight: 72, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(28,28,28,0.92)', marginBottom: 4 },
  topResultsSection: { marginBottom: 6 },
  topResultsCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(28,28,28,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', paddingVertical: 8 },
  topResultHeroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  topHeroArt: { width: 58, height: 58, borderRadius: 14, backgroundColor: '#1C1C1C' },
  topHeroTitle: { color: '#F5F5F5', fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  topResultTrackRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
  recentText: { color: '#F5F5F5', flex: 1, fontSize: 15, fontWeight: '500' },
});
