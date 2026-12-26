import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { useUserData } from '../config';
import { searchYouTubeMusicSongs } from '../youtube/queue';
import { searchYouTubeMusicAll } from '../youtube/search';
import { AlbumCarouselSection, SongCarouselSection } from './FeedSections';
import type { FeedAlbum, FeedSong } from './newbieData';

type DynamicShelf =
  | { id: string; kind: 'songs'; title: string; songs: FeedSong[] }
  | { id: string; kind: 'albums'; title: string; boldSuffix: string; albums: FeedAlbum[] };

const QUERY_TEMPLATES: Array<{ suffix: string; label: string; kind: 'songs' | 'albums'; bold?: string }> = [
  { suffix: 'popular hits', label: 'More hits for you', kind: 'songs' },
  { suffix: 'best albums', label: 'Albums from', kind: 'albums', bold: 'your vibe' },
  { suffix: 'radio mix', label: 'Endless mix', kind: 'songs' },
  { suffix: 'latest songs', label: 'Fresh picks', kind: 'songs' },
  { suffix: 'top tracks', label: 'Because you listen to', kind: 'songs' },
  { suffix: 'chill songs', label: 'Late night picks', kind: 'songs' },
  { suffix: 'essentials albums', label: 'Essential', kind: 'albums', bold: 'collections' },
  { suffix: 'trending songs', label: 'Trending near your taste', kind: 'songs' },
];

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
  const [extraShelves, setExtraShelves] = useState<DynamicShelf[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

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
      .slice(0, 6);
  }, [data.playedSongsHistory]);

  const seedKey = `${topArtists.join('|')}:${refreshKey}`;

  useEffect(() => {
    if (topArtists.length === 0) return;
    const controller = new AbortController();
    const primary = topArtists[refreshKey % topArtists.length];
    const secondary = topArtists[(refreshKey + 1) % topArtists.length] ?? primary;
    seenIdsRef.current = new Set(data.playedSongsHistory.map(s => s.id));

    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) {
          setLoading(true);
          setExtraShelves([]);
        }
        return Promise.all([
          searchYouTubeMusicSongs(`${primary} similar songs mix`, controller.signal),
          searchYouTubeMusicAll(`${secondary} best albums`, controller.signal),
        ]);
      })
      .then(([songs, allResult]) => {
        if (controller.signal.aborted) return;
        const freshSongs: FeedSong[] = [];
        for (const s of songs) {
          if (seenIdsRef.current.has(s.id)) continue;
          seenIdsRef.current.add(s.id);
          freshSongs.push({
            id: s.id,
            videoId: s.videoId,
            name: s.name,
            artistName: s.artistName,
            artworkUrl: s.artworkUrl,
            externalUrl: '',
          });
          if (freshSongs.length >= 20) break;
        }
        setSuggestedSongs(freshSongs);
        setSuggestedAlbums(allResult.albums.slice(0, 14));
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
    const tpl = QUERY_TEMPLATES[(loadMoreTick + refreshKey) % QUERY_TEMPLATES.length];
    const artist = topArtists[(loadMoreTick + refreshKey) % topArtists.length];
    const query = `${artist} ${tpl.suffix}`;
    const shelfId = `shelf-${loadMoreTick}-${artist}-${tpl.suffix}`;

    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) setLoadingMore(true);
        if (tpl.kind === 'albums') {
          return searchYouTubeMusicAll(query, controller.signal).then(res => {
            if (controller.signal.aborted || res.albums.length === 0) return;
            setExtraShelves(prev => {
              if (prev.some(s => s.id === shelfId)) return prev;
              return [
                ...prev,
                {
                  id: shelfId,
                  kind: 'albums',
                  title: tpl.label,
                  boldSuffix: tpl.bold ?? artist,
                  albums: res.albums.slice(0, 14),
                },
              ];
            });
          });
        }
        return searchYouTubeMusicSongs(query, controller.signal).then(songs => {
          if (controller.signal.aborted) return;
          const unique: FeedSong[] = [];
          for (const s of songs) {
            if (seenIdsRef.current.has(s.id)) continue;
            seenIdsRef.current.add(s.id);
            unique.push({
              id: s.id,
              videoId: s.videoId,
              name: s.name,
              artistName: s.artistName,
              artworkUrl: s.artworkUrl,
              externalUrl: '',
            });
            if (unique.length >= 16) break;
          }
          if (unique.length === 0) return;
          const title = tpl.label === 'Because you listen to' ? `Because you listen to ${artist}` : tpl.label;
          setExtraShelves(prev => {
            if (prev.some(s => s.id === shelfId)) return prev;
            return [...prev, { id: shelfId, kind: 'songs', title, songs: unique }];
          });
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMore(false);
      });

    return () => controller.abort();
  }, [loadMoreTick, refreshKey, topArtists]);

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

  const lastSong = data.lastSongPlayed;

  return (
    <View>
      {lastSong && (
        <View style={styles.continueWrap}>
          <Text style={styles.continueHeading}>Continue listening</Text>
          <Pressable
            onPress={() =>
              onSelectSong({
                id: lastSong.id,
                videoId: lastSong.videoId,
                name: lastSong.title,
                artistName: lastSong.artistName,
                artworkUrl: lastSong.artworkUrl,
                externalUrl: '',
              })
            }
            android_ripple={{ color: 'rgba(255,255,255,0.14)', borderless: false, foreground: true }}
            style={styles.continueCard}
          >
            <Image source={{ uri: lastSong.artworkUrl }} contentFit="cover" style={styles.continueArt} />
            <View style={styles.continueMeta}>
              <Text style={styles.continueTag}>Pick up where you left off</Text>
              <Text numberOfLines={1} style={styles.continueTitle}>{lastSong.title}</Text>
              <Text numberOfLines={1} style={styles.continueArtist}>{lastSong.artistName}</Text>
            </View>
            <View style={styles.continuePlayBtn}>
              <Ionicons name="play" size={20} color="#0A0A0A" />
            </View>
          </Pressable>
        </View>
      )}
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
      {extraShelves.map(shelf =>
        shelf.kind === 'songs' ? (
          <SongCarouselSection
            key={shelf.id}
            title={shelf.title}
            songs={shelf.songs}
            compact={compact}
            onSelectSong={onSelectSong}
            onSelectOptions={onSelectOptions}
          />
        ) : (
          <AlbumCarouselSection
            key={shelf.id}
            title={shelf.title}
            boldSuffix={shelf.boldSuffix}
            albums={shelf.albums}
            compact={compact}
            onSelectAlbum={onSelectAlbum}
          />
        ),
      )}
      {(loading || loadingMore) && (
        <View style={styles.loader}>
          <M3LoadingIndicator size={32} color="#B8F22E" />
        </View>
      )}
    </View>
  );
}

export default memo(ForYouFeed);

const styles = StyleSheet.create({
  continueWrap: {
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
  },
  continueHeading: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 10,
  },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(184, 242, 46, 0.25)',
    borderRadius: 18,
    padding: 10,
    overflow: 'hidden',
  },
  continueArt: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: '#1C1C1E',
  },
  continueMeta: {
    flex: 1,
  },
  continueTag: {
    color: '#B8F22E',
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  continueTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  continueArtist: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 12.5,
    marginTop: 1,
  },
  continuePlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: '#B8F22E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  loader: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
