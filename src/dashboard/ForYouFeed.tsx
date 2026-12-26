import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { useUserData } from '../config';
import { searchYouTubeMusicSongs } from '../youtube/queue';
import { searchYouTubeMusicAll } from '../youtube/search';
import { AlbumCarouselSection, SongCarouselSection } from './FeedSections';
import type { FeedAlbum, FeedSong } from './newbieData';

type CachedForYou = {
  suggestedSongs: FeedSong[];
  suggestedAlbums: FeedAlbum[];
  artistTracks: FeedSong[];
  freshMixSongs: FeedSong[];
  chillSongs: FeedSong[];
};

const forYouMemoryCache = new Map<string, CachedForYou>();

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
  const cached = forYouMemoryCache.get(seedKey);

  const [suggestedSongs, setSuggestedSongs] = useState<FeedSong[]>(cached?.suggestedSongs ?? []);
  const [suggestedAlbums, setSuggestedAlbums] = useState<FeedAlbum[]>(cached?.suggestedAlbums ?? []);
  const [artistTracks, setArtistTracks] = useState<FeedSong[]>(cached?.artistTracks ?? []);
  const [freshMixSongs, setFreshMixSongs] = useState<FeedSong[]>(cached?.freshMixSongs ?? []);
  const [chillSongs, setChillSongs] = useState<FeedSong[]>(cached?.chillSongs ?? []);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    if (!primaryArtist) return;
    const hit = forYouMemoryCache.get(seedKey);
    if (hit) {
      Promise.resolve().then(() => {
        setSuggestedSongs(hit.suggestedSongs);
        setSuggestedAlbums(hit.suggestedAlbums);
        setArtistTracks(hit.artistTracks);
        setFreshMixSongs(hit.freshMixSongs);
        setChillSongs(hit.chillSongs);
        setLoading(false);
      });
      return;
    }

    const controller = new AbortController();
    const seen = new Set(data.playedSongsHistory.map(s => s.id));
    const bucket: CachedForYou = {
      suggestedSongs: [],
      suggestedAlbums: [],
      artistTracks: [],
      freshMixSongs: [],
      chillSongs: [],
    };
    let pending = 5;
    const finishOne = () => {
      pending -= 1;
      if (!controller.signal.aborted && pending <= 0) {
        if (bucket.suggestedSongs.length > 0) forYouMemoryCache.set(seedKey, bucket);
        setLoading(false);
      }
    };

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) setLoading(true);
    });

    searchYouTubeMusicSongs(`${primaryArtist} mix`, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mapped = mapSongs(res, seen, 16);
        bucket.suggestedSongs = mapped;
        setSuggestedSongs(mapped);
      })
      .catch(() => undefined)
      .finally(finishOne);

    searchYouTubeMusicAll(`${secondaryArtist} albums`, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mapped = res.albums.slice(0, 14);
        bucket.suggestedAlbums = mapped;
        setSuggestedAlbums(mapped);
      })
      .catch(() => undefined)
      .finally(finishOne);

    searchYouTubeMusicSongs(`${secondaryArtist} hits`, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mapped = mapSongs(res, seen, 16);
        bucket.artistTracks = mapped;
        setArtistTracks(mapped);
      })
      .catch(() => undefined)
      .finally(finishOne);

    searchYouTubeMusicSongs(`${primaryArtist} radio`, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mapped = mapSongs(res, seen, 16);
        bucket.freshMixSongs = mapped;
        setFreshMixSongs(mapped);
      })
      .catch(() => undefined)
      .finally(finishOne);

    searchYouTubeMusicSongs(`${primaryArtist} chill`, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        const mapped = mapSongs(res, seen, 16);
        bucket.chillSongs = mapped;
        setChillSongs(mapped);
      })
      .catch(() => undefined)
      .finally(finishOne);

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
          <M3LoadingIndicator size={34} color="#FFFFFF" />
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
