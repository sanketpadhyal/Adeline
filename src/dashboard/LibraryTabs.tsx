import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  cancelSongDownload,
  clearAudioCache,
  deleteSingleCachedSong,
  deleteSongDownload,
  formatBytes,
  startSongDownload,
  toggleLikedAlbum,
  toggleLikedSong,
  useActiveDownloads,
  useUserData,
  type StoredAlbum,
  type StoredSong,
} from '../config';
import type { FeedAlbum } from './newbieData';

function toFeedAlbum(album: StoredAlbum): FeedAlbum {
  return {
    id: album.id,
    title: album.title,
    artistName: album.artistName,
    artworkUrl: album.artworkUrl,
    kindLabel: album.kindLabel === 'Single' ? 'Single' : 'Album',
    externalUrl: album.externalUrl ?? '',
  };
}

function EmptyState({ icon, title, subtitle }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle: string }) {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIconBox}>
        <Ionicons name={icon} size={28} color="rgba(255,255,255,0.65)" />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
    </View>
  );
}

function formatRelative(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const RecentTab = memo(function RecentTab({
  topPadding,
  scrollY,
  onSelectSong,
  onSelectOptions,
  onSelectAlbum,
}: {
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; title: string; artistName: string; artworkUrl: string }) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const hasAnything = data.playedSongsHistory.length > 0 || data.playedAlbumsHistory.length > 0;

  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
      contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
    >
      {!hasAnything ? (
        <EmptyState
          icon="time-outline"
          title="No listening history yet"
          subtitle="Songs and albums you play will appear here and sync to your cloud backup."
        />
      ) : (
        <>
          {data.playedAlbumsHistory.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitleLight}>
                Recent <Text style={styles.sectionTitleBold}>albums</Text>
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.albumRow}>
                {data.playedAlbumsHistory.map(album => (
                  <Pressable
                    key={album.id}
                    onPress={() => onSelectAlbum(toFeedAlbum(album))}
                    style={styles.albumCard}
                  >
                    <Image source={{ uri: album.artworkUrl }} contentFit="cover" style={styles.albumArt} />
                    <Text numberOfLines={1} style={styles.albumTitle}>{album.title}</Text>
                    <Text numberOfLines={1} style={styles.albumSub}>{album.artistName}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {data.playedSongsHistory.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitleLight}>
                Recent <Text style={styles.sectionTitleBold}>songs</Text>
              </Text>
              {data.playedSongsHistory.map(song => (
                <Pressable
                  key={song.id}
                  onPress={() => onSelectSong({ id: song.id, videoId: song.videoId, name: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
                  android_ripple={{ color: 'rgba(255,255,255,0.1)' }}
                  style={({ pressed }) => [styles.songRow, pressed && styles.songRowPressed]}
                >
                  <Image source={{ uri: song.artworkUrl }} contentFit="cover" style={styles.songArt} />
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={styles.songTitle}>{song.title}</Text>
                    <Text numberOfLines={1} style={styles.songSub}>
                      {song.artistName} · {song.playCount}x · {formatRelative(song.lastPlayedAt)}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`More options for ${song.title}`}
                    hitSlop={8}
                    onPress={() => onSelectOptions?.({ id: song.id, videoId: song.videoId, title: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
                    android_ripple={{ color: 'rgba(255,255,255,0.16)', borderless: false, foreground: true }}
                    style={styles.moreButton}
                  >
                    <Ionicons name="ellipsis-vertical" size={18} color="#FFFFFF" />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </Animated.ScrollView>
  );
});

export const LikedTab = memo(function LikedTab({
  topPadding,
  scrollY,
  onSelectSong,
  onSelectAlbum,
}: {
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const [filter, setFilter] = useState<'all' | 'songs' | 'albums'>('all');
  const likedSongs = useMemo(() => data.likedSongs.filter(i => i.liked), [data.likedSongs]);
  const likedAlbums = useMemo(() => data.likedAlbums.filter(i => i.liked), [data.likedAlbums]);
  const hasAnything = likedSongs.length > 0 || likedAlbums.length > 0;

  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
      contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
    >
      <Text style={styles.pageTitle}>Liked</Text>
      <View style={styles.filterRow}>
        {(['all', 'songs', 'albums'] as const).map(key => {
          const active = filter === key;
          const label = key === 'all' ? 'All' : key === 'songs' ? `Songs (${likedSongs.length})` : `Albums (${likedAlbums.length})`;
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {!hasAnything ? (
        <EmptyState
          icon="heart-outline"
          title="Nothing liked yet"
          subtitle="Tap the heart icon on any song or album to save it here."
        />
      ) : (
        <>
          {(filter === 'all' || filter === 'albums') && likedAlbums.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Liked albums</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.albumRow}>
                {likedAlbums.map(album => (
                  <View key={album.id} style={styles.albumCard}>
                    <Pressable onPress={() => onSelectAlbum(toFeedAlbum(album))}>
                      <Image source={{ uri: album.artworkUrl }} contentFit="cover" style={styles.albumArt} />
                    </Pressable>
                    <View style={styles.albumFoot}>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={styles.albumTitle}>{album.title}</Text>
                        <Text numberOfLines={1} style={styles.albumSub}>{album.artistName}</Text>
                      </View>
                      <Pressable hitSlop={8} onPress={() => toggleLikedAlbum(album)}>
                        <Ionicons name="heart" size={16} color="#B8F22E" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}

          {(filter === 'all' || filter === 'songs') && likedSongs.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Liked songs</Text>
              {likedSongs.map(song => (
                <Pressable
                  key={song.id}
                  onPress={() => onSelectSong({ id: song.id, videoId: song.videoId, name: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
                  android_ripple={{ color: 'rgba(255,255,255,0.1)' }}
                  style={({ pressed }) => [styles.songRow, pressed && styles.songRowPressed]}
                >
                  <Image source={{ uri: song.artworkUrl }} contentFit="cover" style={styles.songArt} />
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={styles.songTitle}>{song.title}</Text>
                    <Text numberOfLines={1} style={styles.songSub}>{song.artistName}</Text>
                  </View>
                  <Pressable hitSlop={10} onPress={() => toggleLikedSong(song)}>
                    <Ionicons name="heart" size={20} color="#B8F22E" />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </Animated.ScrollView>
  );
});

export const CachedTab = memo(function CachedTab({
  topPadding,
  scrollY,
  onSelectSong,
}: {
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
}) {
  const data = useUserData();
  const totalBytes = useMemo(
    () => data.cachedSongs.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [data.cachedSongs],
  );

  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
      contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.pageTitle}>Cached songs</Text>
          <Text style={styles.metaCaption}>
            {data.cachedSongs.length} songs · {formatBytes(totalBytes)} cached
          </Text>
        </View>
        {data.cachedSongs.length > 0 && (
          <Pressable onPress={clearAudioCache} style={styles.clearPill}>
            <Text style={styles.clearPillText}>Clear all</Text>
          </Pressable>
        )}
      </View>

      {data.cachedSongs.length === 0 ? (
        <EmptyState
          icon="sync-circle-outline"
          title="No cached songs yet"
          subtitle="Songs you play are cached automatically for instant offline replay."
        />
      ) : (
        <View style={styles.section}>
          {data.cachedSongs.map(song => (
            <Pressable
              key={song.id}
              onPress={() => onSelectSong({ id: song.id, videoId: song.videoId, name: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
              android_ripple={{ color: 'rgba(255,255,255,0.1)' }}
              style={({ pressed }) => [styles.songRow, pressed && styles.songRowPressed]}
            >
              <Image source={{ uri: song.artworkUrl }} contentFit="cover" style={styles.songArt} />
              <View style={styles.songMeta}>
                <Text numberOfLines={1} style={styles.songTitle}>{song.title}</Text>
                <Text numberOfLines={1} style={styles.songSub}>
                  {song.artistName} · {formatBytes(song.sizeBytes)}
                </Text>
              </View>
              <Pressable hitSlop={10} onPress={() => deleteSingleCachedSong(song.id)}>
                <Ionicons name="trash-outline" size={18} color="rgba(255,255,255,0.55)" />
              </Pressable>
            </Pressable>
          ))}
        </View>
      )}
    </Animated.ScrollView>
  );
});

export const DownloadsTab = memo(function DownloadsTab({
  topPadding,
  scrollY,
  onSelectSong,
}: {
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
}) {
  const data = useUserData();
  const activeMap = useActiveDownloads();
  const activeList = useMemo(() => Object.values(activeMap), [activeMap]);
  const totalBytes = useMemo(
    () => data.downloads.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [data.downloads],
  );

  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
      contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
    >
      <Text style={styles.pageTitle}>Downloads</Text>
      <Text style={[styles.metaCaption, { marginBottom: 14 }]}>
        {data.downloads.length} offline · {formatBytes(totalBytes)}
      </Text>

      {activeList.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Downloading</Text>
          {activeList.map(item => {
            const pct = Math.round(item.progress * 100);
            const failed = item.status === 'failed';
            return (
              <View key={item.song.id} style={styles.downloadCard}>
                <View style={styles.downloadTop}>
                  <Image source={{ uri: item.song.artworkUrl }} contentFit="cover" style={styles.songArt} />
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={styles.songTitle}>{item.song.title}</Text>
                    <Text numberOfLines={1} style={styles.songSub}>
                      {failed
                        ? 'Download failed'
                        : item.totalBytes > 0
                          ? `${formatBytes(item.bytesWritten)} / ${formatBytes(item.totalBytes)} · ${pct}%`
                          : 'Preparing download...'}
                    </Text>
                  </View>
                  {failed ? (
                    <Pressable hitSlop={8} onPress={() => void startSongDownload(item.song)}>
                      <Ionicons name="refresh" size={20} color="#B8F22E" />
                    </Pressable>
                  ) : (
                    <Pressable hitSlop={8} onPress={() => cancelSongDownload(item.song.id)}>
                      <Ionicons name="close-circle-outline" size={22} color="rgba(255,255,255,0.7)" />
                    </Pressable>
                  )}
                </View>
                <View style={styles.hProgressTrack}>
                  <View
                    style={[
                      styles.hProgressFill,
                      {
                        width: `${failed ? 100 : Math.max(4, pct)}%`,
                        backgroundColor: failed ? '#F87171' : '#B8F22E',
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}

      {data.downloads.length === 0 && activeList.length === 0 ? (
        <EmptyState
          icon="arrow-down-circle-outline"
          title="No downloads yet"
          subtitle="Tap Download in the player to save songs for offline listening."
        />
      ) : (
        data.downloads.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Offline songs</Text>
            {data.downloads.map(song => (
              <Pressable
                key={song.id}
                onPress={() => onSelectSong({ id: song.id, videoId: song.videoId, name: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
                android_ripple={{ color: 'rgba(255,255,255,0.1)' }}
                style={({ pressed }) => [styles.songRow, pressed && styles.songRowPressed]}
              >
                <Image source={{ uri: song.artworkUrl }} contentFit="cover" style={styles.songArt} />
                <View style={styles.songMeta}>
                  <Text numberOfLines={1} style={styles.songTitle}>{song.title}</Text>
                  <Text numberOfLines={1} style={styles.songSub}>
                    {song.artistName} · {formatBytes(song.sizeBytes)}
                  </Text>
                </View>
                <Pressable hitSlop={10} onPress={() => deleteSongDownload(song.id)}>
                  <Ionicons name="trash-outline" size={18} color="rgba(255,255,255,0.55)" />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )
      )}
    </Animated.ScrollView>
  );
});

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 150 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  pageTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginBottom: 4 },
  metaCaption: { color: 'rgba(255,255,255,0.58)', fontSize: 12.5 },
  clearPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  clearPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 16 },
  filterChip: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: { backgroundColor: '#FFFFFF', borderRadius: 11 },
  filterLabel: { color: '#F2F2F2', fontSize: 12.5, fontWeight: '600' },
  filterLabelActive: { color: '#0A0A0A', fontWeight: '700' },
  section: { marginBottom: 22 },
  sectionTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', letterSpacing: -0.3, marginBottom: 12 },
  sectionTitleLight: { color: '#FFFFFF', fontSize: 22, fontWeight: '300', letterSpacing: -0.5, marginBottom: 12 },
  sectionTitleBold: { fontWeight: '800' },
  albumRow: { gap: 12 },
  albumCard: { width: 132 },
  albumArt: { width: 132, height: 132, borderRadius: 14, backgroundColor: '#1C1C1E', marginBottom: 7 },
  albumFoot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  albumTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  albumSub: { color: 'rgba(255,255,255,0.58)', fontSize: 12, marginTop: 1 },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginHorizontal: -4,
    borderRadius: 14,
    overflow: 'hidden',
  },
  songRowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  moreButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  songArt: { width: 50, height: 50, borderRadius: 10, backgroundColor: '#1C1C1E' },
  songMeta: { flex: 1 },
  songTitle: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  songSub: { color: 'rgba(255,255,255,0.58)', fontSize: 12, marginTop: 2 },
  downloadCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  downloadTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  hProgressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  hProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 72,
    paddingHorizontal: 28,
  },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginBottom: 6 },
  emptySubtitle: { color: 'rgba(255,255,255,0.58)', fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
