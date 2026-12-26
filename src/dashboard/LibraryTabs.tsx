import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { type ReactNode, memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  cancelSongDownload,
  deleteSongDownload,
  formatBytes,
  MAX_CACHED_SONGS,
  startSongDownload,
  useActiveDownloads,
  useUserData,
  type StoredAlbum,
  type StoredSong,
} from '../config';
import { UniversalPanel } from '../panel/AlertPanel';
import type { FeedAlbum } from './newbieData';
import M3WavyProgress, { M3LoadingIndicator } from '../../modules/m3-wavy-progress';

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

function PlaylistButton({ label, selected, playing, busy = false, onPress, children }: {
  label: string;
  selected?: boolean;
  playing?: boolean;
  busy?: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const filled = selected !== false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      accessibilityState={selected === undefined ? { busy, disabled: busy } : { selected }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      android_ripple={{ color: filled ? '#00000024' : '#FFFFFF30', foreground: true }}
      style={({ pressed }) => [
        selected === undefined ? styles.playlistPlay : styles.likedFilter,
        filled && styles.playlistFilled,
        hovered && (filled ? styles.filledHover : styles.tonalHover),
        (hovered || pressed || playing || busy) && styles.filterHover,
        selected && styles.filterSelected,
      ]}
    >
      {children ?? (busy ? (
        <M3LoadingIndicator size={28} color="#101010" />
      ) : (
        <Ionicons name={playing ? 'pause' : 'play'} size={28} color="#101010" style={!playing && styles.playIcon} />
      ))}
    </Pressable>
  );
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

function useEntrySkeleton(active: boolean) {
  const [visible, setVisible] = useState(active);
  const contentOpacity = useRef(new Animated.Value(active ? 0 : 1)).current;

  useLayoutEffect(() => {
    if (!active) return undefined;
    setVisible(true);
    contentOpacity.stopAnimation();
    contentOpacity.setValue(0);
    const timer = setTimeout(() => {
      setVisible(false);
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }, 220);
    return () => clearTimeout(timer);
  }, [active, contentOpacity]);

  return { visible, contentOpacity };
}

function EntrySkeleton({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.entryLoader]}>
      <M3LoadingIndicator size={46} color="#FFFFFF" />
    </View>
  );
}

export const RecentTab = memo(function RecentTab({
  active,
  topPadding,
  scrollY,
  onSelectSong,
  onSelectOptions,
  onSelectAlbum,
}: {
  active: boolean;
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const { visible, contentOpacity } = useEntrySkeleton(active);
  const hasAnything = data.playedSongsHistory.length > 0 || data.playedAlbumsHistory.length > 0;

  return (
    <View style={styles.tabPage}>
      <Animated.ScrollView
        style={{ opacity: contentOpacity }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        removeClippedSubviews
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
                    onPress={() => onSelectOptions?.({ id: song.id, videoId: song.videoId, name: song.title, artistName: song.artistName, artworkUrl: song.artworkUrl })}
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
      <EntrySkeleton visible={visible} />
    </View>
  );
});

export const LikedTab = memo(function LikedTab({
  active,
  topPadding,
  scrollY,
  onSelectSong,
  onSelectOptions,
  playing,
  busy,
  onPlayAll,
  onSelectAlbum,
}: {
  active: boolean;
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; title: string; artistName: string; artworkUrl: string }) => void;
  playing: boolean;
  busy: boolean;
  onPlayAll: () => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const likedSongs = useMemo(() => data.likedSongs.filter(i => i.liked), [data.likedSongs]);
  const likedAlbums = useMemo(() => data.likedAlbums.filter(i => i.liked), [data.likedAlbums]);
  const { visible, contentOpacity } = useEntrySkeleton(active);
  const [albumsSelected, setAlbumsSelected] = useState(false);
  const showAlbums = likedAlbums.length > 0 && (albumsSelected || !likedSongs.length);
  const coverUrl = (showAlbums ? likedAlbums : likedSongs)[0]?.artworkUrl;
  const hasAnything = likedSongs.length > 0 || likedAlbums.length > 0;

  return (
    <View style={styles.tabPage}>
      <Animated.ScrollView
        style={{ opacity: contentOpacity }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        removeClippedSubviews
        scrollEventThrottle={16}
        onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
        contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
      >
      {!hasAnything ? (
        <EmptyState
          icon="heart-outline"
          title="Nothing liked yet"
          subtitle="Tap the heart icon on any song or album to save it here."
        />
      ) : (
        <>
          <View style={styles.playlistCover}>
            <Ionicons name="heart" size={72} color="#FFFFFF" />
            {coverUrl && (
              <Image
                source={{ uri: coverUrl }}
                recyclingKey={coverUrl}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={140}
                style={StyleSheet.absoluteFill}
              />
            )}
          </View>
          <Text style={styles.playlistTitle}>{showAlbums ? 'Liked albums' : 'Liked songs'}</Text>
          <View style={styles.likedActions}>
            <View style={styles.likedFilters}>
              {[false, true].map(albums => {
                const count = albums ? likedAlbums.length : likedSongs.length;
                const selected = albums === showAlbums;
                if (!count) return null;
                return (
                  <PlaylistButton
                    key={String(albums)}
                    label={albums ? 'Albums' : 'Songs'}
                    selected={selected}
                    onPress={() => setAlbumsSelected(albums)}
                  >
                    <Text style={[styles.likedFilterText, selected && styles.likedFilterTextActive]}>
                      {albums ? 'Albums' : 'Songs'} · {count}
                    </Text>
                  </PlaylistButton>
                );
              })}
            </View>
            {!showAlbums && (
              <PlaylistButton
                label={busy ? 'Loading liked songs' : playing ? 'Pause liked songs' : 'Play liked songs'}
                playing={playing}
                busy={busy}
                onPress={onPlayAll}
              />
            )}
          </View>
          {showAlbums ? (
            <View style={styles.section}>
              {likedAlbums.map(album => (
                <Pressable
                  key={album.id}
                  onPress={() => onSelectAlbum(toFeedAlbum(album))}
                  style={({ pressed }) => [styles.songRow, pressed && styles.songRowPressed]}
                >
                  <Image source={{ uri: album.artworkUrl }} contentFit="cover" style={styles.songArt} />
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={styles.songTitle}>{album.title}</Text>
                    <Text numberOfLines={1} style={styles.songSub}>{album.artistName}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#BBBBBB" />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.section}>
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
      <EntrySkeleton visible={visible} />
    </View>
  );
});

export const CachedTab = memo(function CachedTab({
  active,
  topPadding,
  scrollY,
  onSelectSong,
  onSelectOptions,
  playing,
  busy,
  onPlayAll,
  onClearAll,
}: {
  active: boolean;
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; title: string; artistName: string; artworkUrl: string }) => void;
  playing: boolean;
  busy: boolean;
  onPlayAll: () => void;
  onClearAll: () => void;
}) {
  const data = useUserData();
  const totalBytes = useMemo(
    () => data.cachedSongs.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [data.cachedSongs],
  );
  const { visible, contentOpacity } = useEntrySkeleton(active);

  const count = data.cachedSongs.length;
  const covers = useMemo(() => {
    const urls = [...new Set(data.cachedSongs.map(song => song.artworkUrl).filter(Boolean))];
    return urls.slice(0, urls.length >= 4 ? 4 : 1);
  }, [data.cachedSongs]);

  return (
    <View style={styles.tabPage}>
      <Animated.ScrollView
        style={{ opacity: contentOpacity }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        removeClippedSubviews
        scrollEventThrottle={16}
        onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
        contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
      >
      {count > 0 && (
        <View style={styles.playlistCover}>
          {covers.length ? covers.map(uri => (
            <Image
              key={uri}
              source={{ uri }}
              contentFit="cover"
              cachePolicy="memory-disk"
              style={covers.length === 4 ? styles.coverTile : StyleSheet.absoluteFill}
            />
          )) : <MaterialIcons name="library-music" size={72} color="#FFFFFF" />}
        </View>
      )}
      <Text style={styles.playlistTitle}>Cached songs</Text>
      {count > 0 && (
        <>
          <View style={styles.cachedActions}>
            <View style={styles.cacheInfo}>
              <View style={styles.offlineNote}>
                <Ionicons name="checkmark-circle" size={18} color="#B8F22E" />
                <Text style={styles.offlineNoteText}>Available offline</Text>
              </View>
              <Text style={styles.cacheDetails}>
                {count} {count === 1 ? 'song' : 'songs'} · {formatBytes(totalBytes)} on device
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear cached songs"
              onPress={onClearAll}
              style={({ pressed }) => [styles.cacheClear, pressed && styles.playlistPressed]}
            >
              <Ionicons name="trash-outline" size={22} color="#E2E2E2" />
            </Pressable>
            <PlaylistButton
              label={busy ? 'Loading cached songs' : playing ? 'Pause cached songs' : 'Play cached songs'}
              playing={playing}
              busy={busy}
              onPress={onPlayAll}
            />
          </View>
          <View style={styles.cacheCapacity}>
            <View style={styles.cacheCapacityLabels}>
              <Text style={styles.metaCaption}>Cache capacity</Text>
              <Text style={styles.metaCaption}>{count} / {MAX_CACHED_SONGS} tracks</Text>
            </View>
            <M3WavyProgress
              progress={Math.min(count / MAX_CACHED_SONGS, 1)}
              playing={false}
              indicatorColor="#B8F22E"
              style={styles.cacheCapacityProgress}
            />
          </View>
        </>
      )}
      {count === 0 ? (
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
                  {song.artistName} · {formatBytes(song.sizeBytes)} cached
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More options for ${song.title}`}
                hitSlop={10}
                onPress={() => onSelectOptions?.(song)}
                style={styles.songOptionsButton}
              >
                <Ionicons name="ellipsis-vertical" size={19} color="rgba(255,255,255,0.72)" />
              </Pressable>
            </Pressable>
          ))}
        </View>
      )}
      </Animated.ScrollView>
      <EntrySkeleton visible={visible} />
    </View>
  );
});

export const DownloadsTab = memo(function DownloadsTab({
  active,
  topPadding,
  scrollY,
  onSelectSong,
  onSelectOptions,
  playing = false,
  busy = false,
  onPlayAll,
}: {
  active: boolean;
  topPadding: number;
  scrollY?: Animated.Value;
  onSelectSong: (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }) => void;
  onSelectOptions?: (song: { id: string; videoId?: string; title: string; artistName: string; artworkUrl: string }) => void;
  playing?: boolean;
  busy?: boolean;
  onPlayAll?: () => void;
}) {
  const data = useUserData();
  const activeMap = useActiveDownloads();
  const activeList = useMemo(() => Object.values(activeMap), [activeMap]);
  const [cancelTarget, setCancelTarget] = useState<StoredSong | null>(null);
  const totalBytes = useMemo(
    () => data.downloads.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [data.downloads],
  );
  const { visible, contentOpacity } = useEntrySkeleton(active);
  const count = data.downloads.length;
  const covers = useMemo(() => {
    const urls = [...new Set(data.downloads.map(song => song.artworkUrl).filter(Boolean))];
    return urls.slice(0, urls.length >= 4 ? 4 : 1);
  }, [data.downloads]);

  return (
    <View style={styles.tabPage}>
      <Animated.ScrollView
        style={{ opacity: contentOpacity }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        removeClippedSubviews
        scrollEventThrottle={16}
        onScroll={scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}
        contentContainerStyle={[styles.scroll, { paddingTop: topPadding }]}
      >
      {count > 0 && (
        <View style={styles.playlistCover}>
          {covers.length ? covers.map(uri => (
            <Image
              key={uri}
              source={{ uri }}
              contentFit="cover"
              cachePolicy="memory-disk"
              style={covers.length === 4 ? styles.coverTile : StyleSheet.absoluteFill}
            />
          )) : <Ionicons name="arrow-down-circle-outline" size={72} color="#FFFFFF" />}
        </View>
      )}
      <Text style={styles.playlistTitle}>Downloads</Text>
      {count > 0 && (
        <View style={[styles.cachedActions, styles.downloadsActions]}>
          <View style={styles.cacheInfo}>
            <View style={styles.offlineNote}>
              <Ionicons name="checkmark-circle" size={18} color="#B8F22E" />
              <Text style={styles.offlineNoteText}>Saved offline</Text>
            </View>
            <Text style={styles.cacheDetails}>
              {count} {count === 1 ? 'song' : 'songs'} · {formatBytes(totalBytes)} on device
            </Text>
          </View>
          {onPlayAll && (
            <PlaylistButton
              label={busy ? 'Loading downloads' : playing ? 'Pause downloads' : 'Play downloads'}
              playing={playing}
              busy={busy}
              onPress={onPlayAll}
            />
          )}
        </View>
      )}

      {activeList.length > 0 && (
        <View style={styles.activeDownloadSection}>
          {activeList.map(item => {
            const pct = Math.round(item.progress * 100);
            const failed = item.status === 'failed';
            const preparing = !failed && item.totalBytes <= 0;
            return (
              <View key={item.song.id} style={styles.downloadCard}>
                <View style={styles.downloadTop}>
                  <Image source={{ uri: item.song.artworkUrl }} contentFit="cover" style={styles.songArt} />
                  <View style={styles.songMeta}>
                    <Text numberOfLines={1} style={styles.songTitle}>{item.song.title}</Text>
                    <Text numberOfLines={1} style={styles.songSub}>
                      {failed
                        ? 'Download failed · Tap retry'
                        : preparing
                          ? 'Preparing download...'
                          : `${formatBytes(item.bytesWritten)} / ${formatBytes(item.totalBytes)} · ${pct}%`}
                    </Text>
                  </View>
                  {failed ? (
                    <Pressable hitSlop={8} onPress={() => void startSongDownload(item.song)} style={styles.downloadActionBtn}>
                      <Ionicons name="refresh" size={20} color="#FFFFFF" />
                    </Pressable>
                  ) : (
                    <Pressable hitSlop={8} onPress={() => setCancelTarget(item.song)} style={styles.downloadActionBtn}>
                      <Ionicons name="close" size={18} color="rgba(255,255,255,0.85)" />
                    </Pressable>
                  )}
                </View>
                <M3WavyProgress
                  progress={failed ? 1 : Math.max(0.02, item.progress)}
                  playing={!failed}
                  indicatorColor={failed ? '#F87171' : '#FFFFFF'}
                  style={styles.downloadWavyProgress}
                />
              </View>
            );
          })}
        </View>
      )}

      {count === 0 && activeList.length === 0 ? (
        <EmptyState
          icon="arrow-down-circle-outline"
          title="No downloads yet"
          subtitle="Tap Download in the player to save songs for offline listening."
        />
      ) : (
        count > 0 && (
          <View style={styles.section}>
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`More options for ${song.title}`}
                  hitSlop={10}
                  onPress={() => onSelectOptions?.(song)}
                  style={styles.songOptionsButton}
                >
                  <Ionicons name="ellipsis-vertical" size={19} color="rgba(255,255,255,0.72)" />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )
      )}
      </Animated.ScrollView>
      <EntrySkeleton visible={visible} />
      {cancelTarget && (
        <UniversalPanel visible onClose={() => setCancelTarget(null)}>
          {closePanel => (
            <View style={styles.cancelSheet}>
              <Image source={{ uri: cancelTarget.artworkUrl }} contentFit="cover" style={styles.cancelArt} />
              <Text accessibilityRole="alert" style={styles.cancelTitle}>Cancel download?</Text>
              <Text numberOfLines={2} style={styles.cancelSongName}>{cancelTarget.title}</Text>
              {cancelTarget.artistName ? (
                <Text numberOfLines={1} style={styles.cancelArtist}>{cancelTarget.artistName}</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yes, cancel download"
                onPress={() => {
                  const id = cancelTarget.id;
                  closePanel();
                  cancelSongDownload(id);
                }}
                style={({ pressed }) => [styles.cancelYesButton, pressed && styles.cancelYesPressed]}
              >
                <Text style={styles.cancelYesLabel}>Yes, cancel</Text>
              </Pressable>
            </View>
          )}
        </UniversalPanel>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tabPage: { flex: 1 },
  entryLoader: { zIndex: 5, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -76 }] },
  scroll: { paddingHorizontal: 16, paddingBottom: 150 },
  pageTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginBottom: 4 },
  metaCaption: { color: 'rgba(255,255,255,0.58)', fontSize: 12.5 },
  cacheCapacity: { marginVertical: 16, gap: 5 },
  cacheCapacityLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  cacheCapacityProgress: { width: '100%', height: 8 },
  playlistCover: { alignSelf: 'center', width: '49%', maxWidth: 208, aspectRatio: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 8, backgroundColor: '#25252C', marginTop: 6, marginBottom: 20 },
  coverTile: { width: '50%', height: '50%' },
  playlistTitle: { color: '#FFFFFF', fontSize: 32, fontWeight: '900', letterSpacing: -1, marginBottom: 10 },
  cachedActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  downloadsActions: { marginBottom: 18 },
  activeDownloadSection: { gap: 10, marginBottom: 12 },
  cacheInfo: { flex: 1, gap: 5 },
  offlineNote: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offlineNoteText: { flexShrink: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  cacheDetails: { color: 'rgba(255,255,255,0.72)', fontSize: 13 },
  cacheClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  playIcon: { marginLeft: 3 },
  playlistPlay: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  playlistPressed: { opacity: 0.75, transform: [{ scale: 0.95 }] },
  section: { marginBottom: 22 },
  likedActions: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, marginBottom: 14 },
  likedFilters: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  likedFilter: { overflow: 'hidden', borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.13)', paddingHorizontal: 14, paddingVertical: 10 },
  filterHover: { borderRadius: 14 },
  filterSelected: { borderRadius: 9 },
  filledHover: { backgroundColor: '#E6E6E6' },
  tonalHover: { backgroundColor: 'rgba(255,255,255,0.23)' },
  playlistFilled: { backgroundColor: '#FFFFFF' },
  likedFilterText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  likedFilterTextActive: { color: '#101010' },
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
  songOptionsButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  songTitle: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  songSub: { color: 'rgba(255,255,255,0.58)', fontSize: 12, marginTop: 2 },
  downloadCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  downloadTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  downloadActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadWavyProgress: {
    height: 22,
    width: '100%',
  },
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
  cancelSheet: {
    alignItems: 'center',
    paddingTop: 6,
  },
  cancelArt: {
    width: 96,
    height: 96,
    borderRadius: 16,
    backgroundColor: '#1C1C1E',
    marginBottom: 16,
  },
  cancelTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 8,
    textAlign: 'center',
  },
  cancelSongName: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 2,
  },
  cancelArtist: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 22,
  },
  cancelYesButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  cancelYesPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  cancelYesLabel: {
    color: '#101010',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
