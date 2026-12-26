import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { useUserData } from '../config';
import { searchYouTubeMusicSongs } from '../youtube/queue';
import { searchYouTubeMusicAll } from '../youtube/search';
import { AlbumCarouselSection, SongCarouselSection } from './FeedSections';
import type { FeedAlbum, FeedSong } from './newbieData';

function mapSongs(
  raw: Array<{ id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }>,
  exclude: Set<string>,
  limit: number,
): FeedSong[] {
  const out: FeedSong[] = [];
  for (const s of raw) {
    if (exclude.has(s.id)) continue;
    exclude.add(s.id);
    out.push({
      id: s.id,
      videoId: s.videoId,
      name: s.name,
      artistName: s.artistName,
      artworkUrl: s.artworkUrl,
      externalUrl: '',
    });
    if (out.length >= limit) break;
  }
  return out;
}

function ForYouFeed({
  compact,
  refreshKey,
  onSelectSong,
  onSelectOptions,
  onSelectAlbum,
}: {
  compact: boolean;
  refreshKey: number;
  onSelectSong: (song: FeedSong) => void;
  onSelectOptions: (song: FeedSong) => void;
  onSelectAlbum: (album: FeedAlbum) => void;
}) {
  const data = useUserData();
  const [suggestedSongs, setSuggestedSongs] = useState<FeedSong[]>([]);
  const [suggestedAlbums, setSuggestedAlbums] = useState<FeedAlbum[]>([]);
  const [artistTracks, setArtistTracks] = useState<FeedSong[]>([]);
  const [freshMixSongs, setFreshMixSongs] = useState<FeedSong[]>([]);
  const [chillSongs, setChillSongs] = useState<FeedSong[]>([]);
  const [loading, setLoading] = useState(false);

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
  const secondaryArtist = topArtists[(refreshKey + 1) % Math.max(1, topArtists.length)] ?? primaryArtist;
  const seedKey = `${topArtists.join('|')}:${refreshKey}`;

  useEffect(() => {
    if (!primaryArtist) return;
    const controller = new AbortController();

    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) setLoading(true);
        return Promise.all([
          searchYouTubeMusicSongs(`${primaryArtist} similar songs mix`, controller.signal),
          searchYouTubeMusicAll(`${secondaryArtist} best albums`, controller.signal),
          searchYouTubeMusicSongs(`${secondaryArtist} top tracks`, controller.signal),
          searchYouTubeMusicSongs(`${primaryArtist} radio hits`, controller.signal),
          searchYouTubeMusicSongs(`${primaryArtist} chill acoustic`, controller.signal),
        ]);
      })
      .then(([mixRes, albumsRes, topRes, radioRes, chillRes]) => {
        if (controller.signal.aborted) return;
        const seen = new Set(data.playedSongsHistory.map(s => s.id));
        setSuggestedSongs(mapSongs(mixRes, seen, 16));
        setArtistTracks(mapSongs(topRes, seen, 16));
        setFreshMixSongs(mapSongs(radioRes, seen, 16));
        setChillSongs(mapSongs(chillRes, seen, 16));
        setSuggestedAlbums(albumsRes.albums.slice(0, 14));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [seedKey, primaryArtist, secondaryArtist]);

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

  const continueSongs = useMemo<FeedSong[]>(() => {
    const merged: FeedSong[] = [...recentSongs];
    const seen = new Set(merged.map(s => s.id));
    for (const s of suggestedSongs) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      merged.push(s);
      if (merged.length >= 16) break;
    }
    return merged;
  }, [recentSongs, suggestedSongs]);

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
      {artistTracks.length > 0 && secondaryArtist && (
        <SongCarouselSection
          title={`Because you listen to ${secondaryArtist}`}
          songs={artistTracks}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {freshMixSongs.length > 0 && (
        <SongCarouselSection
          title="Fresh mixes for you"
          songs={freshMixSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {chillSongs.length > 0 && (
        <SongCarouselSection
          title="Late night picks"
          songs={chillSongs}
          compact={compact}
          onSelectSong={onSelectSong}
          onSelectOptions={onSelectOptions}
        />
      )}
      {loading && suggestedSongs.length === 0 && (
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
