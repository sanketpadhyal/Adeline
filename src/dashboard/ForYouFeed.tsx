import AsyncStorage from '@react-native-async-storage/async-storage';
import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { useUserData } from '../config';
import { searchYouTubeMusicSummary } from '../youtube/search';
import { AlbumCarouselSection, ArtistCarouselSection, SongCarouselSection } from './FeedSections';
import type { FeedAlbum, FeedArtist, FeedSong } from './newbieData';

type CachedForYou = {
  tracks: FeedSong[];
  albums: FeedAlbum[];
  artists: FeedArtist[];
};

const CACHE_KEY_PREFIX = '@adeline/for-you-cache:v1:';
const forYouMemoryCache = new Map<string, CachedForYou>();

function ForYouFeed({
  compact,
  refreshKey,
  onSelectSong,
  onSelectOptions,
  onSelectAlbum,
  onSelectArtist,
}: {
  compact: boolean;
  refreshKey: number;
  onSelectSong: (song: FeedSong) => void;
  onSelectOptions: (song: FeedSong) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
  onSelectArtist?: (artist: FeedArtist) => void;
}) {
  const data = useUserData();
  const topArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of data.playedSongsHistory) {
      const artist = s.artistName.split(/[,&]/)[0].trim();
      if (!artist) continue;
      counts.set(artist, (counts.get(artist) ?? 0) + s.playCount);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 4);
  }, [data.playedSongsHistory]);

  const primaryArtist = topArtists[refreshKey % Math.max(1, topArtists.length)] ?? '';
  const cacheKey = `${CACHE_KEY_PREFIX}${primaryArtist.toLowerCase()}`;
  const memHit = forYouMemoryCache.get(cacheKey);

  const [tracks, setTracks] = useState<FeedSong[]>(memHit?.tracks ?? []);
  const [albums, setAlbums] = useState<FeedAlbum[]>(memHit?.albums ?? []);
  const [artists, setArtists] = useState<FeedArtist[]>(memHit?.artists ?? []);
  const [loading, setLoading] = useState(!memHit && Boolean(primaryArtist));

  useEffect(() => {
    if (!primaryArtist) return;
    const hit = forYouMemoryCache.get(cacheKey);
    if (hit && refreshKey === 0) {
      Promise.resolve().then(() => {
        setTracks(hit.tracks);
        setAlbums(hit.albums);
        setArtists(hit.artists);
        setLoading(false);
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let appliedDisk = false;

    if (refreshKey === 0) {
      AsyncStorage.getItem(cacheKey)
        .then(raw => {
          if (!raw || controller.signal.aborted) return;
          const parsed = JSON.parse(raw) as CachedForYou;
          if (parsed?.tracks?.length > 0) {
            appliedDisk = true;
            forYouMemoryCache.set(cacheKey, parsed);
            setTracks(parsed.tracks);
            setAlbums(parsed.albums ?? []);
            setArtists(parsed.artists ?? []);
            setLoading(false);
          }
        })
        .catch(() => undefined);
    }

    searchYouTubeMusicSummary(primaryArtist, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mappedTracks: FeedSong[] = res.tracks.slice(0, 24).map(t => ({
          id: t.id,
          videoId: t.videoId,
          name: t.title,
          artistName: t.artistName,
          artworkUrl: t.artworkUrl,
          externalUrl: '',
        }));
        const mappedArtists: FeedArtist[] = res.artists.slice(0, 12).map(a => ({
          id: a.id,
          name: a.name,
          genre: a.subtitle || 'Artist',
          artworkUrl: a.artworkUrl,
        }));
        const payload: CachedForYou = {
          tracks: mappedTracks,
          albums: res.albums.slice(0, 16),
          artists: mappedArtists,
        };
        if (mappedTracks.length > 0 || payload.albums.length > 0) {
          forYouMemoryCache.set(cacheKey, payload);
          void AsyncStorage.setItem(cacheKey, JSON.stringify(payload)).catch(() => undefined);
          setTracks(mappedTracks);
          setAlbums(payload.albums);
          setArtists(mappedArtists);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timeout);
        if (!controller.signal.aborted && !appliedDisk) setLoading(false);
      });

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [cacheKey, primaryArtist, refreshKey]);

  const recentSongs = useMemo<FeedSong[]>(
    () =>
      data.playedSongsHistory.slice(0, 12).map(s => ({
        id: s.id,
        videoId: s.videoId,
        name: s.title,
        artistName: s.artistName,
        artworkUrl: s.artworkUrl,
        externalUrl: '',
      })),
    [data.playedSongsHistory],
  );

  const freshTracks = useMemo(() => {
    const played = new Set(data.playedSongsHistory.map(s => s.id));
    return tracks.filter(t => !played.has(t.id));
  }, [tracks, data.playedSongsHistory]);

  const continueSongs = useMemo<FeedSong[]>(() => {
    const merged: FeedSong[] = [...recentSongs];
    const seen = new Set(merged.map(s => s.id));
    for (const t of freshTracks) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      merged.push(t);
      if (merged.length >= 16) break;
    }
    return merged;
  }, [recentSongs, freshTracks]);

  const recentAlbums = useMemo<FeedAlbum[]>(
    () =>
      data.playedAlbumsHistory.slice(0, 14).map(a => ({
        id: a.id,
        title: a.title,
        artistName: a.artistName,
        artworkUrl: a.artworkUrl,
        kindLabel: a.kindLabel === 'Single' ? 'Single' : 'Album',
        externalUrl: a.externalUrl ?? '',
      })),
    [data.playedAlbumsHistory],
  );

  const pickedSongs = useMemo(() => freshTracks.slice(0, 12), [freshTracks]);
  const moreSongs = useMemo(() => freshTracks.slice(12, 24), [freshTracks]);

  return (
    <View>
      {continueSongs.length > 0 && (
        <SongCarouselSection
          title="Continue playing"
          songs={continueSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {recentAlbums.length > 0 && (
        <AlbumCarouselSection
          title="Last played"
          boldSuffix="albums"
          albums={recentAlbums}
          compact={compact}
          onSelectAlbum={onSelectAlbum}
        />
      )}
      {pickedSongs.length > 0 && (
        <SongCarouselSection
          title="Picked for your taste"
          songs={pickedSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {albums.length > 0 && (
        <AlbumCarouselSection
          title="Albums you'll"
          boldSuffix="love"
          albums={albums}
          compact={compact}
          onSelectAlbum={onSelectAlbum}
        />
      )}
      {artists.length > 0 && onSelectArtist && (
        <ArtistCarouselSection
          title="Artists for you"
          artists={artists}
          compact={compact}
          onSelectArtist={onSelectArtist}
        />
      )}
      {moreSongs.length > 0 && primaryArtist && (
        <SongCarouselSection
          title={`More like ${primaryArtist}`}
          songs={moreSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {loading && freshTracks.length === 0 && (
        <View style={styles.loader}>
          <M3LoadingIndicator size={32} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}

export default memo(ForYouFeed);

const styles = StyleSheet.create({
  loader: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
