import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { getCached, setCached } from '../cache/cacheKeeper';
import { fetchInnertubeBrowse } from './innertube';
import { detectUserCountry } from './newbieData';
import { SongCarouselSkeleton } from './Skeletons';

const FALLBACK_COUNTRY = 'us';

export type TrendingSong = {
  id: string;
  rank: number;
  name: string;
  artistName: string;
  artworkUrl: string;
};

type RawSong = {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function TrendingSongRow({
  song,
  compact,
  onPress,
  onPressOptions,
}: {
  song: TrendingSong;
  compact: boolean;
  onPress?: () => void;
  onPressOptions?: () => void;
}) {
  return (
    <View style={styles.songRowOuter}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Play ${song.name} by ${song.artistName}`}
        onPress={onPress}
        android_ripple={{ color: 'rgba(255, 255, 255, 0.12)', borderless: false, foreground: true }}
        style={[styles.songRow, compact && styles.compactSongRow]}
      >
        <View style={[styles.coverWrap, compact && styles.compactCoverWrap]}>
          <Image
            source={{ uri: song.artworkUrl }}
            contentFit="cover"
            cachePolicy="memory-disk"
            allowDownscaling
            transition={0}
            style={styles.cover}
          />
        </View>

        <View style={styles.meta}>
          <Text numberOfLines={1} style={[styles.songTitle, compact && styles.compactSongTitle]}>
            {song.name}
          </Text>
          <Text numberOfLines={1} style={[styles.artist, compact && styles.compactArtist]}>
            {song.artistName}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More options for ${song.name}`}
          onPress={onPressOptions}
          hitSlop={8}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.16)', borderless: false, foreground: true }}
          style={styles.moreButton}
        >
          <Ionicons
            name="ellipsis-vertical"
            size={compact ? 18 : 19}
            color="#FFFFFF"
          />
        </Pressable>
      </Pressable>
    </View>
  );
}

function TrendingSongs({
  compact = false,
  refreshKey = 0,
  onSelectSong,
  onPlayAll,
  onSelectOptions,
}: {
  compact?: boolean;
  refreshKey?: number;
  onSelectSong?: (song: TrendingSong) => void;
  onPlayAll?: (songs: TrendingSong[]) => void;
  onSelectOptions?: (song: TrendingSong) => void;
}) {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<TrendingSong[]>>(null);
  const [songs, setSongs] = useState<TrendingSong[]>(() => getCached<TrendingSong[]>('trending-songs') ?? []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectUserCountry(controller.signal);
        const explore = await fetchInnertubeBrowse('FEmusic_explore', controller.signal, country, refreshKey > 0).catch(() => []);
        const ytTrending = explore.find(s => s.title.toLowerCase().includes('trending'))?.songs ?? [];
        if (!controller.signal.aborted && ytTrending.length > 0) {
          const mapped = ytTrending.map((s, idx) => ({
            id: s.id,
            rank: idx + 1,
            name: s.name,
            artistName: s.artistName,
            artworkUrl: s.artworkUrl,
          }));
          setCached('trending-songs', mapped);
          setSongs(mapped);
          return;
        }

        let res = await fetch(
          `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/32/songs.json`,
          { signal: controller.signal },
        );
        if (!res.ok && country !== FALLBACK_COUNTRY) {
          res = await fetch(
            `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/32/songs.json`,
            { signal: controller.signal },
          );
        }
        if (!res.ok) return;

        const json: { feed?: { results?: RawSong[] } } = await res.json();
        const parsed: TrendingSong[] = (json.feed?.results ?? [])
          .filter(
            (s): s is { id?: string; name: string; artistName: string; artworkUrl100: string } =>
              typeof s.name === 'string' &&
              typeof s.artistName === 'string' &&
              typeof s.artworkUrl100 === 'string',
          )
          .map((s, idx) => ({
            id: s.id ?? `${idx}-${s.name}`,
            rank: idx + 1,
            name: s.name,
            artistName: s.artistName,
            artworkUrl: s.artworkUrl100.replace('100x100bb', '120x120bb'),
          }));

        if (!controller.signal.aborted && parsed.length > 0) {
          setCached('trending-songs', parsed);
          setSongs(parsed);
        }
      } catch {
      } finally {
        clearTimeout(timeout);
      }
    }

    void load();
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [refreshKey]);

  if (songs.length === 0) return <SongCarouselSkeleton compact={compact} />;

  const columns = chunk(songs, 4);
  const sidePad = compact ? 14 : 16;
  const columnWidth = Math.min(Math.round(Math.min(width, 680) - sidePad - 36), 318);
  const snapStride = columnWidth + 14;

  function snapOnRelease(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = event.nativeEvent.contentOffset.x;
    const vx = event.nativeEvent.velocity?.x ?? 0;
    const rawPage = x / snapStride;
    const base = Math.floor(rawPage);
    const frac = rawPage - base;
    let target = frac >= 0.45 ? base + 1 : base;
    if (vx > 0.55) target = base + 1;
    else if (vx < -0.55) target = base;
    target = Math.max(0, Math.min(columns.length - 1, target));
    listRef.current?.scrollToOffset({ offset: target * snapStride, animated: true });
  }

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          Trending Songs
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play all trending songs"
          onPress={() => onPlayAll?.(songs)}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.16)', borderless: false, foreground: true }}
          style={styles.playAllButton}
        >
          <Text style={styles.playAllLabel}>Play all</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        horizontal
        nestedScrollEnabled
        overScrollMode="never"
        data={columns}
        keyExtractor={(_, idx) => `tr-${idx}`}
        showsHorizontalScrollIndicator={false}
        decelerationRate={0.86}
        onScrollEndDrag={snapOnRelease}
        getItemLayout={(_, index) => ({
          length: snapStride,
          offset: snapStride * index,
          index,
        })}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 14 },
        ]}
        renderItem={({ item: group }) => (
          <View style={[styles.column, { width: columnWidth }]}>
            {group.map(song => (
              <TrendingSongRow
                key={song.id}
                song={song}
                compact={compact}
                onPress={() => onSelectSong?.(song)}
                onPressOptions={() => onSelectOptions?.(song)}
              />
            ))}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 22,
  },
  compactSection: {
    marginTop: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  compactHeading: {
    fontSize: 17,
  },
  playAllButton: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  playAllLabel: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '500',
  },
  carousel: {
    alignItems: 'flex-start',
  },
  column: {
    gap: 8,
  },
  songRowOuter: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 2,
    paddingRight: 4,
  },
  compactSongRow: {
    gap: 10,
    paddingVertical: 2,
    paddingRight: 4,
  },
  coverWrap: {
    width: 50,
    height: 50,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  compactCoverWrap: {
    width: 46,
    height: 46,
    borderRadius: 5,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  songTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  compactSongTitle: {
    fontSize: 13,
  },
  artist: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '400',
  },
  compactArtist: {
    fontSize: 11.5,
  },
  moreButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default memo(TrendingSongs);
