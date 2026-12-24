import { Image } from 'expo-image';
import { memo, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getCached, setCached } from '../cache/cacheKeeper';
import { fetchInnertubeBrowse } from './innertube';
import { detectUserCountry } from './newbieData';
import { AlbumCarouselSkeleton } from './Skeletons';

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

function AlbumCard({
  album,
  compact,
  onPress,
}: {
  album: PopularAlbum;
  compact: boolean;
  onPress?: () => void;
}) {
  const coverSize = compact ? 136 : 156;

  return (
    <View
      style={[
        styles.cardOuter,
        compact && styles.compactCardOuter,
        { width: coverSize + 12 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${album.kindLabel}: ${album.title} by ${album.artistName}`}
        onPress={onPress}
        android_ripple={{ color: 'rgba(255, 255, 255, 0.12)', borderless: false, foreground: true }}
        style={[styles.card, compact && styles.compactCard]}
      >
        <View style={[styles.coverWrap, { width: coverSize, height: coverSize }]}>
          <Image
            source={{ uri: album.artworkUrl }}
            contentFit="cover"
            cachePolicy="memory-disk"
            allowDownscaling
            transition={0}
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
    </View>
  );
}

function PopularAlbums({
  compact = false,
  refreshKey = 0,
  onSelectAlbum,
}: {
  compact?: boolean;
  refreshKey?: number;
  onSelectAlbum?: (album: PopularAlbum) => void;
}) {
  const [albums, setAlbums] = useState<PopularAlbum[]>(() => getCached<PopularAlbum[]>('popular-albums') ?? []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    async function load() {
      try {
        const country = await detectUserCountry(controller.signal);
        const explore = await fetchInnertubeBrowse('FEmusic_explore', controller.signal, country, refreshKey > 0).catch(() => []);
        const ytAlbums = explore.find(s => s.title.toLowerCase().includes('album'))?.albums ?? [];
        if (!controller.signal.aborted && ytAlbums.length > 0) {
          const mapped = ytAlbums.map(a => ({
            id: a.id,
            title: a.title,
            artistName: a.artistName,
            kindLabel: a.kindLabel,
            artworkUrl: a.artworkUrl,
          }));
          setCached('popular-albums', mapped);
          setAlbums(mapped);
          return;
        }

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
              artworkUrl: a.artworkUrl100.replace('100x100bb', '240x240bb'),
            };
          });

        if (!controller.signal.aborted && parsed.length > 0) {
          setCached('popular-albums', parsed);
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
  }, [refreshKey]);

  if (albums.length === 0) return <AlbumCarouselSkeleton compact={compact} />;

  const sidePad = compact ? 16 : 20;
  const itemStride = (compact ? 136 : 156) + 22;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          Popular <Text style={styles.headingBold}>albums and singles</Text>
        </Text>
      </View>

      <FlatList
        horizontal
        nestedScrollEnabled
        overScrollMode="never"
        data={albums}
        keyExtractor={item => item.id}
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({
          length: itemStride,
          offset: itemStride * index,
          index,
        })}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 10 },
        ]}
        renderItem={({ item: album }) => (
          <AlbumCard
            album={album}
            compact={compact}
            onPress={() => onSelectAlbum?.(album)}
          />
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
    alignItems: 'stretch',
  },
  cardOuter: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  compactCardOuter: {
    borderRadius: 14,
  },
  card: {
    flex: 1,
    padding: 6,
    paddingBottom: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  compactCard: {
    padding: 5,
    paddingBottom: 8,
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

export default memo(PopularAlbums);
