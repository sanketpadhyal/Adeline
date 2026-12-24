import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const FALLBACK_COUNTRY = 'us';

export type PopularAlbum = {
  id: string;
  title: string;
  artistName: string;
  kindLabel: 'Album' | 'Single';
  artworkUrl: string;
};

type RawAlbum = {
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

function AlbumCard({
  album,
  compact,
  onPress,
}: {
  album: PopularAlbum;
  compact: boolean;
  onPress?: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  function onPressIn() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.96,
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

  const cardRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: compact ? [14, 22] : [16, 26],
  });

  const coverSize = compact ? 136 : 156;

  return (
    <Animated.View
      style={[
        styles.cardOuter,
        {
          width: coverSize + 12,
          borderRadius: cardRadius,
          transform: [{ scale }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${album.kindLabel}: ${album.title} by ${album.artistName}`}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: 'rgba(184, 242, 46, 0.16)', borderless: false, foreground: true }}
        style={({ pressed }) => [
          styles.card,
          compact && styles.compactCard,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={[styles.coverWrap, { width: coverSize, height: coverSize }]}>
          <Image
            source={{ uri: album.artworkUrl }}
            contentFit="cover"
            transition={240}
            style={styles.cover}
          />
        </View>
        <View style={styles.meta}>
          <Text style={styles.kind}>{album.kindLabel}</Text>
          <Text numberOfLines={2} style={[styles.title, compact && styles.compactTitle]}>
            {album.title}
          </Text>
          <Text numberOfLines={1} style={[styles.artist, compact && styles.compactArtist]}>
            {album.artistName}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function PopularAlbums({
  compact = false,
  onSelectAlbum,
}: {
  compact?: boolean;
  onSelectAlbum?: (album: PopularAlbum) => void;
}) {
  const [albums, setAlbums] = useState<PopularAlbum[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectCountry(controller.signal);
        let res = await fetch(
          `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/25/albums.json`,
          { signal: controller.signal },
        );
        if (!res.ok && country !== FALLBACK_COUNTRY) {
          res = await fetch(
            `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/25/albums.json`,
            { signal: controller.signal },
          );
        }
        if (!res.ok) return;

        const json: { feed?: { results?: RawAlbum[] } } = await res.json();
        const parsed: PopularAlbum[] = (json.feed?.results ?? [])
          .filter(
            (a): a is { id?: string; name: string; artistName: string; artworkUrl100: string } =>
              typeof a.name === 'string' &&
              typeof a.artistName === 'string' &&
              typeof a.artworkUrl100 === 'string',
          )
          .map((a, idx) => {
            const isSingle = /\s*[-–(]\s*(Single|EP)\b/i.test(a.name);
            const cleanTitle = a.name.replace(/\s*[-–]\s*Single$/i, '').trim();
            return {
              id: a.id ?? `${idx}-${cleanTitle}`,
              title: cleanTitle,
              artistName: a.artistName,
              kindLabel: isSingle ? 'Single' : 'Album',
              artworkUrl: a.artworkUrl100.replace('100x100bb', '400x400bb'),
            };
          });

        if (!controller.signal.aborted && parsed.length > 0) {
          setAlbums(parsed);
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

  if (albums.length === 0) return null;

  const sidePad = compact ? 16 : 22;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          Popular <Text style={styles.headingBold}>albums and singles</Text>
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 10 },
        ]}
      >
        {albums.map(album => (
          <AlbumCard
            key={album.id}
            album={album}
            compact={compact}
            onPress={() => onSelectAlbum?.(album)}
          />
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
    marginBottom: 12,
  },
  heading: {
    color: '#F4F4F5',
    fontSize: 22,
    fontWeight: '300',
    letterSpacing: -0.5,
  },
  headingBold: {
    fontWeight: '800',
  },
  compactHeading: {
    fontSize: 19,
  },
  carousel: {
    alignItems: 'flex-start',
  },
  cardOuter: {
    overflow: 'hidden',
  },
  card: {
    padding: 6,
    paddingBottom: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  compactCard: {
    padding: 5,
    paddingBottom: 8,
  },
  cardPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  coverWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  meta: {
    marginTop: 9,
    paddingHorizontal: 2,
    gap: 2,
  },
  kind: {
    color: '#9A9AA4',
    fontSize: 12,
    fontWeight: '500',
  },
  title: {
    color: '#F4F4F5',
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 19,
    letterSpacing: -0.2,
  },
  compactTitle: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  artist: {
    color: '#9A9AA4',
    fontSize: 12.5,
    fontWeight: '400',
    marginTop: 1,
  },
  compactArtist: {
    fontSize: 11.5,
  },
});
