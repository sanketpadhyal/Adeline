import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import {
  Pressable,
  ScrollView,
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

const GENRES: { id: string; label: string; color: string }[] = [
  { id: 'pop', label: 'Pop', color: '#B8F22E' },
  { id: 'hiphop', label: 'Hip-Hop', color: '#F59E0B' },
  { id: 'bollywood', label: 'Bollywood', color: '#FF4D6D' },
  { id: 'punjabi', label: 'Punjabi', color: '#A855F7' },
  { id: 'rock', label: 'Rock', color: '#EF4444' },
  { id: 'lofi', label: 'Lo-Fi', color: '#38BDF8' },
  { id: 'rnb', label: 'R&B', color: '#EC4899' },
  { id: 'electronic', label: 'Electronic', color: '#22D3EE' },
  { id: 'indie', label: 'Indie', color: '#34D399' },
  { id: 'workout', label: 'Workout', color: '#FB923C' },
  { id: 'romance', label: 'Romance', color: '#F43F5E' },
  { id: 'focus', label: 'Focus', color: '#818CF8' },
];

export function SongCarouselSection({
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
  if (songs.length === 0) return null;

  const columns = chunk(songs, 4);
  const sidePad = compact ? 16 : 20;
  const columnWidth = Math.min(Math.round(Math.min(width, 680) - sidePad - 36), 348);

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
                      transition={220}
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
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function AlbumCarouselSection({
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

  const sidePad = compact ? 16 : 20;
  const coverSize = compact ? 136 : 156;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, boldSuffix ? styles.headingLight : undefined, compact && styles.compactHeading]}>
          {title}
          {boldSuffix ? <Text style={styles.headingBold}> {boldSuffix}</Text> : null}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.albumCarousel,
          { paddingHorizontal: sidePad, gap: 10 },
        ]}
      >
        {albums.map(album => (
          <View
            key={album.id}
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
                  transition={220}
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
        ))}
      </ScrollView>
    </View>
  );
}

export function ArtistCarouselSection({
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

  const sidePad = compact ? 16 : 20;
  const avatarSize = compact ? 98 : 114;

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          {title}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.carousel,
          { paddingHorizontal: sidePad, gap: 14 },
        ]}
      >
        {artists.map(artist => (
          <View key={artist.id} style={[styles.artistOuter, { width: avatarSize + 8 }]}>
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
                  transition={220}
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
        ))}
      </ScrollView>
    </View>
  );
}

export function GenreGridSection({
  compact = false,
  onSelectGenre,
}: {
  compact?: boolean;
  onSelectGenre?: (genreId: string) => void;
}) {
  const sidePad = compact ? 16 : 20;
  const columns = chunk(GENRES, 2);

  return (
    <View style={[styles.section, compact && styles.compactSection]}>
      <View style={[styles.headerRow, { paddingHorizontal: sidePad }]}>
        <Text style={[styles.heading, compact && styles.compactHeading]}>
          Moods & genres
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
        {columns.map((pair, idx) => (
          <View key={idx} style={styles.genreCol}>
            {pair.map(genre => (
              <View key={genre.id} style={styles.genreOuter}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={genre.label}
                  onPress={() => onSelectGenre?.(genre.id)}
                  android_ripple={{ color: 'rgba(255, 255, 255, 0.14)', borderless: false, foreground: true }}
                  style={[styles.genrePill, compact && styles.compactGenrePill]}
                >
                  <View style={[styles.genreAccent, { backgroundColor: genre.color }]} />
                  <Text numberOfLines={1} style={[styles.genreLabel, compact && styles.compactGenreLabel]}>
                    {genre.label}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 28,
  },
  compactSection: {
    marginTop: 22,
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
  headingLight: {
    fontWeight: '300',
    letterSpacing: -0.5,
  },
  headingBold: {
    fontWeight: '800',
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
  albumCarousel: {
    alignItems: 'stretch',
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
  },
  songCoverWrap: {
    width: 58,
    height: 58,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#242424',
  },
  compactSongCoverWrap: {
    width: 52,
    height: 52,
    borderRadius: 5,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  songMeta: {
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
  songArtist: {
    color: '#A1A1AA',
    fontSize: 13.5,
    fontWeight: '400',
  },
  compactSongArtist: {
    fontSize: 12.5,
  },
  moreButton: {
    width: 32,
    height: 36,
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
  genreCol: {
    gap: 10,
  },
  genreOuter: {
    borderRadius: 10,
    overflow: 'hidden',
  },
  genrePill: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 148,
    height: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingRight: 14,
    gap: 12,
  },
  compactGenrePill: {
    width: 134,
    height: 44,
    gap: 10,
  },
  genreAccent: {
    width: 5,
    height: '100%',
  },
  genreLabel: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  compactGenreLabel: {
    fontSize: 13.5,
  },
});
