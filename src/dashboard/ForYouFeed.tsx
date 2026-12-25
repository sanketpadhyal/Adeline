import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { useUserData } from '../config';
import { searchYouTubeMusicSongs } from '../youtube/queue';
import { searchYouTubeMusicAll } from '../youtube/search';
import { AlbumCarouselSection, SongCarouselSection } from './FeedSections';
import type { FeedAlbum, FeedSong } from './newbieData';

function ForYouFeed({
  compact,
  refreshKey,
  loadMoreTick,
  onSelectSong,
  onSelectOptions,
  onSelectAlbum,
}: {
  compact: boolean;
  refreshKey: number;
  loadMoreTick: number;
  onSelectSong: (song: FeedSong) => void;
  onSelectOptions: (song: FeedSong) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const [suggestedSongs, setSuggestedSongs] = useState<FeedSong[]>([]);
  const [suggestedAlbums, setSuggestedAlbums] = useState<FeedAlbum[]>([]);
  const [moreSongs, setMoreSongs] = useState<FeedSong[]>([]);
  const [loading, setLoading] = useState(false);

  const topArtists = useMemo(() => {
    return [...data.playedSongsHistory]
      .sort((a, b) => b.playCount - a.playCount)
      .map(s => s.artistName.split(/[,&]/)[0].trim())
      .filter(Boolean)
      .slice(0, 3);
  }, [data.playedSongsHistory]);
  const seedKey = `${topArtists.join('|')}:${refreshKey}`;

  useEffect(() => {
    if (topArtists.length === 0) return;
    const controller = new AbortController();
    const primary = topArtists[refreshKey % topArtists.length];
    const secondary = topArtists[(refreshKey + 1) % topArtists.length] ?? primary;

    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) setLoading(true);
        return Promise.all([
          searchYouTubeMusicSongs(`${primary} similar songs mix`, controller.signal),
          searchYouTubeMusicAll(`${secondary} best albums`, controller.signal),
        ]);
      })
      .then(([songs, allResult]) => {
        if (controller.signal.aborted) return;
        setSuggestedSongs(
          songs.slice(0, 16).map(s => ({
            id: s.id,
            videoId: s.videoId,
            name: s.name,
            artistName: s.artistName,
            artworkUrl: s.artworkUrl,
            externalUrl: '',
          })),
        );
        setSuggestedAlbums(allResult.albums.slice(0, 12));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [seedKey, refreshKey, topArtists]);

  useEffect(() => {
    if (loadMoreTick <= 0 || topArtists.length === 0) return;
    const controller = new AbortController();
    const artist = topArtists[loadMoreTick % topArtists.length];
    searchYouTubeMusicSongs(`${artist} hits radio`, controller.signal)
      .then(songs => {
        if (controller.signal.aborted) return;
        setMoreSongs(prev => {
          const seen = new Set(prev.map(i => i.id));
          const additions = songs
            .filter(s => !seen.has(s.id))
            .slice(0, 12)
            .map(s => ({
              id: s.id,
              videoId: s.videoId,
              name: s.name,
              artistName: s.artistName,
              artworkUrl: s.artworkUrl,
              externalUrl: '',
            }));
          return [...prev, ...additions].slice(0, 48);
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [loadMoreTick, topArtists]);

  const recentSongs = useMemo<FeedSong[]>(
    () =>
      data.playedSongsHistory.slice(0, 16).map(s => ({
        id: s.id,
        videoId: s.videoId,
        name: s.title,
        artistName: s.artistName,
        artworkUrl: s.artworkUrl,
        externalUrl: '',
      })),
    [data.playedSongsHistory],
  );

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

  return (
    <View>
      {recentSongs.length > 0 && (
        <SongCarouselSection
          title="Last played songs"
          songs={recentSongs}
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
      {suggestedSongs.length > 0 && (
        <SongCarouselSection
          title="Picked for your taste"
          songs={suggestedSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {suggestedAlbums.length > 0 && (
        <AlbumCarouselSection
          title="Albums you'll"
          boldSuffix="love"
          albums={suggestedAlbums}
          compact={compact}
          onSelectAlbum={onSelectAlbum}
        />
      )}
      {moreSongs.length > 0 && (
        <SongCarouselSection
          title="More based on your history"
          songs={moreSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {loading && (
        <View style={styles.loader}>
          <M3LoadingIndicator size={32} color="#B8F22E" />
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
