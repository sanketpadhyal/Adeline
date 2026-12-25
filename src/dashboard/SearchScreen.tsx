import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { FeedAlbum } from './newbieData';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { getYouTubeMusicSearchSuggestions, searchYouTubeMusicSummary, type YTSearchFilter } from '../youtube/search';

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
type SearchKind = 'All' | 'Songs' | 'Videos' | 'Albums' | 'Artists';
type SearchSuggestions = { queries: string[]; tracks: CatalogTrack[]; albums: CatalogAlbum[]; artists: CatalogArtist[] };

const SEARCH_CACHE_KEY = '@adeline/catalog-search:';
const SEARCH_KINDS: SearchKind[] = ['All', 'Songs', 'Videos', 'Albums', 'Artists'];
const EMPTY_SEARCH_DATA: SearchData = { tracks: [], albums: [], artists: [] };
const EMPTY_SUGGESTIONS: SearchSuggestions = { queries: [], tracks: [], albums: [], artists: [] };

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
  const [suggestionData, setSuggestionData] = useState<SearchSuggestions>(EMPTY_SUGGESTIONS);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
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
        if (cached && !controller.signal.aborted) setData(cached);
        return searchYouTubeMusicSummary(normalized, controller.signal, searchFilter).then(yt => ({
          tracks: yt.tracks,
          albums: yt.albums.map(a => ({ ...a, externalUrl: a.externalUrl ?? '' })),
          artists: yt.artists,
        }));
      }).then(result => {
        if (!controller.signal.aborted) {
          setData(result);
          setSearched(true);
          setSearchFailed(false);
          void writeSearchCache(normalized, kind, result);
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
      { title: kind === 'Videos' ? 'Videos' : 'Songs', enabled: kind === 'All' || kind === 'Songs' || kind === 'Videos', items: data.tracks },
      { title: 'Albums', enabled: kind === 'All' || kind === 'Albums', items: data.albums },
      { title: 'Artists', enabled: kind === 'All' || kind === 'Artists', items: data.artists },
    ];
    return available.filter(section => section.enabled && section.items.length > 0);
  }, [data, kind]);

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
          colors={['#240007', '#240007', 'rgba(36,0,7,0.92)', 'rgba(36,0,7,0)']}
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
              colors={['#240007', '#240007', 'rgba(36,0,7,0.92)', 'rgba(36,0,7,0)']}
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
              <Ionicons name="arrow-back" size={22} color="#FFD4D5" />
            </Pressable>
          ) : (
            <MaterialIcons name="search" size={22} color="#FFD4D5" />
          )}
          <TextInput
            value={query}
            onChangeText={handleQueryChange}
            placeholder="Search songs, artists, albums"
            placeholderTextColor="#D4868D"
            selectionColor="#FF6B61"
            returnKeyType="search"
            onSubmitEditing={() => {
              const q = queryRef.current.trim();
              if (q) selectRecent(q);
            }}
            style={styles.input}
            accessibilityLabel="Search music catalog"
          />
          {loading ? <M3LoadingIndicator size={20} color="#FF817A" /> : query.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => handleQueryChange('')} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color="#E99298" />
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
                  <Ionicons name="time-outline" size={20} color="#E99A9F" />
                  <Text numberOfLines={1} style={styles.recentText}>{value}</Text>
                  <Ionicons name="arrow-up-outline" size={18} color="#E99A9F" />
                </Pressable>
              ))}
            </>
          ) : (
            <View style={styles.startTyping}>
              <Text style={styles.startTypingText}>Start typing to search YouTube Music</Text>
            </View>
          )}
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
                      colors={['rgba(50, 6, 14, 0.56)', 'rgba(36, 0, 7, 0.84)', 'rgba(20, 0, 4, 0.94)']}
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
  screen: { flex: 1, backgroundColor: '#240007' },
  clipArea: { flex: 1, overflow: 'hidden', zIndex: 2 },
  pinnedHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, paddingBottom: 4 },
  topHeaderSlot: { height: 54, marginTop: -2, justifyContent: 'center' },
  searchBar: { height: 54, marginHorizontal: 18, marginTop: 18, marginBottom: 10, paddingHorizontal: 18, borderRadius: 27, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#450914', borderWidth: 1, borderColor: 'rgba(255,133,136,0.08)' },
  input: { flex: 1, minWidth: 0, color: '#FFE4E5', fontSize: 16, fontWeight: '500', paddingVertical: 0 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 146, paddingBottom: 180 },
  startTyping: { flex: 1, minHeight: 360, alignItems: 'center', justifyContent: 'center' },
  startTypingText: { color: '#E99A9F', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 17 },
  emptyTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '700', textAlign: 'center' },
  emptyMessage: { color: '#A1A1AA', fontSize: 14, textAlign: 'center', marginTop: 7, marginBottom: 28 },
  filters: { gap: 8, paddingHorizontal: 18, paddingBottom: 14 },
  filtersInline: { gap: 8, paddingTop: 2, paddingBottom: 12 },
  filter: { height: 36, borderRadius: 18, overflow: 'hidden' },
  filterPress: { flex: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3A0711' },
  filterActive: { backgroundColor: '#FF6B61' },
  filterText: { color: '#F6C9CC', fontSize: 14, fontWeight: '600' },
  filterTextActive: { color: '#36040B' },
  results: { paddingHorizontal: 18, paddingTop: 146, paddingBottom: 200 },
  sectionHeading: { color: '#FF8178', fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginTop: 14, marginBottom: 10 },
  resultRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, overflow: 'hidden', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,130,132,0.08)' },
  pressed: { opacity: 0.72 },
  art: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#3A0711' },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  artistArt: { borderRadius: 27 },
  resultMeta: { flex: 1, minWidth: 0 },
  resultTitle: { color: '#FFE5E6', fontSize: 16, fontWeight: '700' },
  resultSubtitle: { color: '#D99A9F', fontSize: 13, marginTop: 3 },
  loading: { minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: 13 },
  loadingText: { color: 'rgba(255,255,255,0.72)', fontSize: 14 },
  noResults: { color: '#D99A9F', fontSize: 16, textAlign: 'center', paddingTop: 52 },
  searchError: { alignItems: 'center', paddingTop: 44, paddingHorizontal: 12, gap: 8 },
  searchErrorTitle: { color: '#FFE4E5', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  searchErrorAction: { color: '#FF8178', fontSize: 14, fontWeight: '600' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: '#33050D', marginBottom: 3 },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingHorizontal: 14, overflow: 'hidden', backgroundColor: '#33050D', marginBottom: 3 },
  suggestionIconWrap: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#9D1238', alignItems: 'center', justifyContent: 'center' },
  recommendedCard: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 10, minHeight: 72, borderRadius: 16, overflow: 'hidden', backgroundColor: '#3B0812', marginBottom: 4 },
  topResultsSection: { marginBottom: 6 },
  skelWrap: { paddingTop: 12, gap: 10 },
  skelHeading: { width: 132, height: 22, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)', marginBottom: 4 },
  skelRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  skelArt: { width: 52, height: 52, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  skelTextCol: { flex: 1, gap: 8 },
  skelLineLong: { width: '78%', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.1)' },
  skelLineShort: { width: '46%', height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.07)' },
  topResultsCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#4B1722', borderWidth: 1, borderColor: 'rgba(255,130,132,0.10)', paddingVertical: 8 },
  topResultHeroRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,191,194,0.12)', overflow: 'hidden' },
  topHeroArt: { width: 58, height: 58, borderRadius: 14, backgroundColor: '#3A0711' },
  topHeroTitle: { color: '#FFE5E6', fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  topResultTrackRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
  recentText: { color: '#FFE4E5', flex: 1, fontSize: 15, fontWeight: '500' },
});
