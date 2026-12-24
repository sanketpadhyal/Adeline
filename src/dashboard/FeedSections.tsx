import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useRef } from 'react';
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
import type { FeedAlbum, FeedArtist, FeedSong } from './newbieData';

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export const SongCarouselSection = memo(function SongCarouselSection({
  title,
  songs,
  compact = false,
  onSelectSong,
  onPlayAll,
  onSelectOptions,
}: {
  title: string;
  songs: FeedSong[];
  compact?: boolean;
  onSelectSong?: (song: FeedSong) => void;
  onPlayAll?: (songs: FeedSong[]) => void;
  onSelectOptions?: (song: FeedSong) => void;
}) {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<FeedSong[]>>(null);
  if (songs.length === 0) return null;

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
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play all ${title}`}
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
        keyExtractor={(_, idx) => `${title}-${idx}`}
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
              <View key={song.id} style={styles.songRowOuter}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${song.name} by ${song.artistName}`}
                  onPress={() => onSelectSong?.(song)}
                  android_ripple={{ color: 'rgba(255, 255, 255, 0.12)', borderless: false, foreground: true }}
                  style={[styles.songRow, compact && styles.compactSongRow]}
                >
                  <View style={[styles.songCoverWrap, compact && styles.compactSongCoverWrap]}>
                    <Image
                      source={{ uri: song.artworkUrl }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      allowDownscaling
                      transition={0}
                      style={styles.image}
                    />
                  </View>
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={[styles.songTitle, compact && styles.compactSongTitle]}>
                      {song.name}
                    </Text>
                    <Text numberOfLines={1} style={[styles.songArtist, compact && styles.compactSongArtist]}>
                      {song.artistName}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`More options for ${song.name}`}
                    onPress={() => onSelectOptions?.(song)}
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
            ))}
          </View>
        )}
      />
    </View>
  );
});

export const AlbumCarouselSection = memo(function AlbumCarouselSection({
  title,
  boldSuffix,
  albums,
  compact = false,
  onSelectAlbum,
}: {
  title: string;
  boldSuffix?: string;
  albums: FeedAlbum[];
  compact?: boolean;
  onSelectAlbum?: (album: FeedAlbum) => void;
}) {
  if (albums.length === 0) return null;

  const sidePad = compact ? 14 : 16;
  const coverSize = compact ? 118 : 134;
  const itemStride = coverSize + 20;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, boldSuffix ? styles.headingLight : undefined, compact && styles.compactHeading]}>
          {title}
          {boldSuffix ? <Text style={styles.headingBold}> {boldSuffix}</Text> : null}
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
          styles.albumCarousel,
          { paddingHorizontal: sidePad, gap: 10 },
        ]}
        renderItem={({ item: album }) => (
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
              onPress={() => onSelectAlbum?.(album)}
              android_ripple={{ color: 'rgba(255, 255, 255, 0.12)', borderless: false, foreground: true }}
              style={[styles.card, compact && styles.compactCard]}
            >
              <View style={[styles.albumCoverWrap, { width: coverSize, height: coverSize }]}>
                <Image
                  source={{ uri: album.artworkUrl }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  allowDownscaling
                  transition={0}
                  style={styles.image}
                />
              </View>
              <View style={styles.albumMeta}>
                <Text style={styles.kind}>{album.kindLabel}</Text>
                <Text numberOfLines={2} style={[styles.albumTitle, compact && styles.compactAlbumTitle]}>
                  {album.title}
                </Text>
                <Text numberOfLines={1} style={[styles.albumArtist, compact && styles.compactAlbumArtist]}>
                  {album.artistName}
                </Text>
              </View>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
});

export const ArtistCarouselSection = memo(function ArtistCarouselSection({
  title,
  artists,
  compact = false,
  onSelectArtist,
}: {
  title: string;
  artists: FeedArtist[];
  compact?: boolean;
  onSelectArtist?: (artist: FeedArtist) => void;
}) {
  if (artists.length === 0) return null;

  const sidePad = compact ? 14 : 16;
  const avatarSize = compact ? 82 : 94;
  const artistStride = avatarSize + 20;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          {title}
        </Text>
      </View>

      <FlatList
        horizontal
        nestedScrollEnabled
        overScrollMode="never"
        data={artists}
        keyExtractor={item => item.id}
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({
          length: artistStride,
          offset: artistStride * index,
          index,
        })}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={5}
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 14 },
        ]}
        renderItem={({ item: artist }) => (
          <View style={[styles.artistOuter, { width: avatarSize + 8 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={artist.name}
              onPress={() => onSelectArtist?.(artist)}
              android_ripple={{ color: 'rgba(255, 255, 255, 0.14)', borderless: false, foreground: true }}
              style={styles.artistCard}
            >
              <View
                style={[
                  styles.avatarWrap,
                  { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 },
                ]}
              >
                <Image
                  source={{ uri: artist.artworkUrl }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  allowDownscaling
                  transition={0}
                  style={styles.image}
                />
              </View>
              <Text numberOfLines={1} style={[styles.artistName, compact && styles.compactArtistName]}>
                {artist.name}
              </Text>
              <Text numberOfLines={1} style={styles.artistGenre}>
                {artist.genre}
              </Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
});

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
  headingLight: {
    fontWeight: '300',
    letterSpacing: -0.45,
  },
  headingBold: {
    fontWeight: '800',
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
  albumCarousel: {
    alignItems: 'stretch',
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
  },
  songCoverWrap: {
    width: 50,
    height: 50,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  compactSongCoverWrap: {
    width: 46,
    height: 46,
    borderRadius: 5,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  songMeta: {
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
  songArtist: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '400',
  },
  compactSongArtist: {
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
  albumCoverWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  albumMeta: {
    marginTop: 9,
    paddingHorizontal: 2,
    gap: 2,
  },
  kind: {
    color: '#9A9AA4',
    fontSize: 12,
    fontWeight: '500',
  },
  albumTitle: {
    color: '#F4F4F5',
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 19,
    letterSpacing: -0.2,
  },
  compactAlbumTitle: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  albumArtist: {
    color: '#9A9AA4',
    fontSize: 12.5,
    fontWeight: '400',
    marginTop: 1,
  },
  compactAlbumArtist: {
    fontSize: 11.5,
  },
  artistOuter: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  artistCard: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  avatarWrap: {
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  artistName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  compactArtistName: {
    fontSize: 13,
  },
  artistGenre: {
    color: '#9A9AA4',
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
});
