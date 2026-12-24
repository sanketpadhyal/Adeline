import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect, useState } from 'react';
import {
  FlatList,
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
          hitSlop={10}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.16)', borderless: true }}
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
  const sidePad = compact ? 16 : 20;
  const columnWidth = Math.min(Math.round(Math.min(width, 680) - sidePad - 36), 348);
  const snapStride = columnWidth + 16;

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
        horizontal
        nestedScrollEnabled
        overScrollMode="never"
        data={columns}
        keyExtractor={(_, idx) => `tr-${idx}`}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        disableIntervalMomentum
        snapToInterval={snapStride}
        snapToAlignment="start"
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
          { paddingHorizontal: sidePad, gap: 16 },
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
    marginTop: 26,
  },
  compactSection: {
    marginTop: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  compactHeading: {
    fontSize: 19,
  },
  playAllButton: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  playAllLabel: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '500',
  },
  carousel: {
    alignItems: 'flex-start',
  },
  column: {
    gap: 10,
  },
  songRowOuter: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 2,
    paddingRight: 2,
  },
  compactSongRow: {
    gap: 12,
    paddingVertical: 2,
    paddingRight: 2,
  },
  coverWrap: {
    width: 58,
    height: 58,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  compactCoverWrap: {
    width: 52,
    height: 52,
    borderRadius: 5,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  meta: {
    flex: 1,
    gap: 3,
  },
  songTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  compactSongTitle: {
    fontSize: 14.5,
  },
  artist: {
    color: '#A1A1AA',
    fontSize: 13.5,
    fontWeight: '400',
  },
  compactArtist: {
    fontSize: 12.5,
  },
  moreButton: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default memo(TrendingSongs);
