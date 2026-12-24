import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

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

async function detectCountry(signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch('https://get.geojs.io/v1/ip/country.json', { signal });
    if (!res.ok) return FALLBACK_COUNTRY;
    const data: { country?: unknown } = await res.json();
    if (typeof data.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
      return data.country.toLowerCase();
    }
  } catch {
  }
  return FALLBACK_COUNTRY;
}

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
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  function onPressIn() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.98,
        speed: 32,
        bounciness: 0,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 1,
        speed: 28,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }

  function onPressOut() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        speed: 20,
        bounciness: 6,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: false,
      }),
    ]).start();
  }

  const rowRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 16],
  });

  return (
    <Animated.View
      style={[
        styles.songRowOuter,
        {
          borderRadius: rowRadius,
          transform: [{ scale }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Play ${song.name} by ${song.artistName}`}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: 'rgba(255, 255, 255, 0.12)', borderless: false, foreground: true }}
        style={({ pressed }) => [
          styles.songRow,
          compact && styles.compactSongRow,
          pressed && styles.songPressed,
        ]}
      >
        <View style={[styles.coverWrap, compact && styles.compactCoverWrap]}>
          <Image
            source={{ uri: song.artworkUrl }}
            contentFit="cover"
            transition={220}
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
    </Animated.View>
  );
}

export default function TrendingSongs({
  compact = false,
  onSelectSong,
  onPlayAll,
  onSelectOptions,
}: {
  compact?: boolean;
  onSelectSong?: (song: TrendingSong) => void;
  onPlayAll?: (songs: TrendingSong[]) => void;
  onSelectOptions?: (song: TrendingSong) => void;
}) {
  const { width } = useWindowDimensions();
  const [songs, setSongs] = useState<TrendingSong[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectCountry(controller.signal);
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
            artworkUrl: s.artworkUrl100.replace('100x100bb', '240x240bb'),
          }));

        if (!controller.signal.aborted && parsed.length > 0) {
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
  }, []);

  if (songs.length === 0) return null;

  const columns = chunk(songs, 4);
  const sidePad = compact ? 16 : 20;
  const columnWidth = Math.min(Math.round(Math.min(width, 680) - sidePad - 36), 348);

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
          style={({ pressed }) => [
            styles.playAllButton,
            pressed && styles.playAllPressed,
          ]}
        >
          <Text style={styles.playAllLabel}>Play all</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={columnWidth + 16}
        snapToAlignment="start"
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 16 },
        ]}
      >
        {columns.map((group, colIdx) => (
          <View key={colIdx} style={[styles.column, { width: columnWidth }]}>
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
        ))}
      </ScrollView>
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
  playAllPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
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
  songPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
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
