import { getPersistentCached, setPersistentCached } from '../cache/cacheKeeper';
import { detectUserCountry } from './geo';
import { fetchInnertubeBrowse } from './innertube';

const FALLBACK_COUNTRY = 'us';

export type FeedSong = {
  id: string;
  videoId?: string;
  externalUrl?: string;
  name: string;
  artistName: string;
  artworkUrl: string;
};

export type FeedAlbum = {
  id: string;
  collectionId?: number;
  externalUrl?: string;
  title: string;
  artistName: string;
  kindLabel: 'Album' | 'Single';
  artworkUrl: string;
};

export type FeedArtist = {
  id: string;
  name: string;
  genre: string;
  artworkUrl: string;
  externalUrl?: string;
};

export type NewbieFeedData = {
  quickPicks: FeedSong[];
  topArtists: FeedArtist[];
  globalHits: FeedSong[];
  lateNight: FeedAlbum[];
  energyBoost: FeedSong[];
  freshAlbums: FeedAlbum[];
  classics: FeedSong[];
};

export type MoodFeedData = {
  songs: FeedSong[];
  albums: FeedAlbum[];
  artists: FeedArtist[];
};

type RawRssItem = {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
  genres?: { name?: string }[];
};

type RawItunesItem = {
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
  artistViewUrl?: string;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function fetchRss(
  country: string,
  kind: 'songs' | 'albums',
  limit: number,
  signal: AbortSignal,
): Promise<RawRssItem[]> {
  try {
    let res = await fetch(
      `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/${limit}/${kind}.json`,
      { signal },
    );
    if (!res.ok && country !== FALLBACK_COUNTRY) {
      res = await fetch(
        `https://rss.marketingtools.apple.com/api/v2/${FALLBACK_COUNTRY}/music/most-played/${limit}/${kind}.json`,
        { signal },
      );
    }
    if (!res.ok) return [];
    const json: { feed?: { results?: RawRssItem[] } } = await res.json();
    return json.feed?.results ?? [];
  } catch {
    return [];
  }
}

async function fetchItunesSearch(
  term: string,
  entity: 'song' | 'album',
  country: string,
  limit: number,
  signal: AbortSignal,
): Promise<RawItunesItem[]> {
  try {
    const encoded = encodeURIComponent(term);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encoded}&media=music&entity=${entity}&country=${country}&limit=${limit}`,
      { signal },
    );
    if (!res.ok) return [];
    const json: { results?: RawItunesItem[] } = await res.json();
    return json.results ?? [];
  } catch {
    return [];
  }
}

function toFeedSongs(items: RawRssItem[], prefix: string, size = '120x120bb'): FeedSong[] {
  return items
    .filter(
      (s): s is { id?: string; name: string; artistName: string; artworkUrl100: string } =>
        typeof s.name === 'string' &&
        typeof s.artistName === 'string' &&
        typeof s.artworkUrl100 === 'string',
    )
    .map((s, idx) => ({
      id: `${prefix}-${s.id ?? idx}`,
      name: s.name,
      artistName: s.artistName,
      artworkUrl: s.artworkUrl100.replace('100x100bb', size),
    }));
}

function itunesToFeedSongs(items: RawItunesItem[], prefix: string): FeedSong[] {
  const seen = new Set<string>();
  const out: FeedSong[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item.trackName || !item.artistName || !item.artworkUrl100) continue;
    const key = `${item.trackName.toLowerCase()}-${item.artistName.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `${prefix}-${item.trackId ?? i}`,
      name: item.trackName,
      artistName: item.artistName,
      artworkUrl: item.artworkUrl100.replace('100x100bb', '120x120bb'),
      externalUrl: item.trackViewUrl,
    });
  }
  return out;
}

function itunesToFeedAlbums(items: RawItunesItem[], prefix: string): FeedAlbum[] {
  const seen = new Set<string>();
  const out: FeedAlbum[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const title = item.collectionName ?? item.trackName;
    if (!title || !item.artistName || !item.artworkUrl100) continue;
    const cleanTitle = title.replace(/\s*[-–]\s*Single$/i, '').trim();
    const key = cleanTitle.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const isSingle = /\s*[-–(]\s*(Single|EP)\b/i.test(title);
    out.push({
      id: `${prefix}-${item.collectionId ?? item.trackId ?? i}`,
      collectionId: item.collectionId,
      externalUrl: item.collectionViewUrl,
      title: cleanTitle,
      artistName: item.artistName,
      kindLabel: isSingle ? 'Single' : 'Album',
      artworkUrl: item.artworkUrl100.replace('100x100bb', '240x240bb'),
    });
  }
  return out;
}

const MOOD_SEARCH_TERMS = {
  workout: 'workout motivation hits',
  feel_good: 'feel good pop hits',
  romance: 'romantic love songs',
  energize: 'upbeat high energy hits',
  focus: 'focus instrumental music',
  party: 'party dance hits',
  chill: 'chill acoustic lofi',
  sad: 'sad heartbreak songs',
  sleep: 'calm sleep ambient music',
  commute: 'commute drive hits',
  indie: 'indie alternative hits',
  retro: 'classic retro throwback hits',
  hip_hop: 'hip hop rap hits',
  lofi: 'lofi chill beats',
  rock: 'rock anthems hits',
  devotional: 'devotional peaceful bhajans',
  travel: 'road trip travel songs',
} as const;

export async function loadMoodFeed(
  mood: keyof typeof MOOD_SEARCH_TERMS,
  signal: AbortSignal,
): Promise<MoodFeedData> {
  const country = await detectUserCountry(signal);
  const cacheKey = `mood-feed:${country}:${mood}`;
  const cached = await getPersistentCached<MoodFeedData>(cacheKey);
  if (cached && (cached.songs.length > 0 || cached.albums.length > 0 || cached.artists.length > 0)) {
    return cached;
  }

  const term = MOOD_SEARCH_TERMS[mood];
  const [songResults, albumResults] = await Promise.all([
    fetchItunesSearch(term, 'song', country, 50, signal),
    fetchItunesSearch(term, 'album', country, 50, signal),
  ]);
  const songs = itunesToFeedSongs(songResults, `${mood}-song`);
  const albums = itunesToFeedAlbums(albumResults, `${mood}-album`);
  const seenArtists = new Set<string>();
  const artists: FeedArtist[] = [];

  for (const item of [...songResults, ...albumResults]) {
    const name = item.artistName?.trim();
    const artworkUrl = item.artworkUrl100;
    if (!name || !artworkUrl) continue;
    const artistKey = item.artistId?.toString() ?? name.toLowerCase();
    if (seenArtists.has(artistKey)) continue;
    seenArtists.add(artistKey);
    artists.push({
      id: `artist-${artistKey}`,
      name,
      genre: item.primaryGenreName ?? 'Artist',
      artworkUrl: artworkUrl.replace('100x100bb', '240x240bb'),
      externalUrl: item.artistViewUrl,
    });
    if (artists.length === 24) break;
  }

  const result = { songs, albums, artists };
  if (songs.length > 0 || albums.length > 0 || artists.length > 0) {
    await setPersistentCached(cacheKey, result);
  }
  return result;
}

export async function loadNewbieFeed(
  signal: AbortSignal,
  forceRefresh = false,
): Promise<NewbieFeedData> {
  const country = await detectUserCountry(signal);
  const feedKey = `newbie-feed:${country}`;
  if (!forceRefresh) {
    const cached = await getPersistentCached<NewbieFeedData>(feedKey);
    if (cached) return cached;
  }
  const globalCountry = country === 'us' ? 'gb' : 'us';

  const [homeShelves, exploreShelves, chartShelves, globalExplore] = await Promise.all([
    fetchInnertubeBrowse('FEmusic_home', signal, country, forceRefresh).catch(() => []),
    fetchInnertubeBrowse('FEmusic_explore', signal, country, forceRefresh).catch(() => []),
    fetchInnertubeBrowse('FEmusic_charts', signal, country, forceRefresh).catch(() => []),
    fetchInnertubeBrowse('FEmusic_explore', signal, globalCountry, forceRefresh).catch(() => []),
  ]);

  const ytTrending =
    exploreShelves.find(s => s.title.toLowerCase().includes('trending'))?.songs ?? [];
  const ytNewVideos =
    exploreShelves.find(s => s.title.toLowerCase().includes('music video'))?.songs ?? [];
  const ytNewAlbums =
    exploreShelves.find(s => s.title.toLowerCase().includes('album'))?.albums ?? [];
  const ytArtists =
    chartShelves.find(s => s.title.toLowerCase().includes('artist'))?.artists ?? [];
  const ytGlobalTrending =
    globalExplore.find(s => s.title.toLowerCase().includes('trending'))?.songs ?? [];
  const ytHomeAlbums = homeShelves.flatMap(s => s.albums);
  const ytHomeSongs = homeShelves.flatMap(s => s.songs);

  if (ytTrending.length > 0 || ytNewAlbums.length > 0 || ytArtists.length > 0) {
    const result: NewbieFeedData = {
      quickPicks: shuffle([...ytTrending, ...ytHomeSongs]).slice(0, 16),
      topArtists: ytArtists.slice(0, 14),
      globalHits: ytGlobalTrending.slice(0, 16),
      lateNight: ytHomeAlbums.slice(0, 12),
      energyBoost: ytNewVideos.slice(0, 16),
      freshAlbums: ytNewAlbums.slice(0, 12),
      classics: shuffle(ytNewVideos).slice(0, 16),
    };
    await setPersistentCached(feedKey, result);
    return result;
  }

  const [
    localSongs,
    localAlbums,
    globalSongs,
    chillAlbums,
    energySongs,
    classicSongs,
  ] = await Promise.all([
    fetchRss(country, 'songs', 60, signal),
    fetchRss(country, 'albums', 40, signal),
    fetchRss(globalCountry, 'songs', 24, signal),
    fetchItunesSearch('chill acoustic lofi', 'album', country, 18, signal),
    fetchItunesSearch('workout party hits', 'song', country, 24, signal),
    fetchItunesSearch('evergreen hits', 'song', country, 24, signal),
  ]);

  const parsedLocalSongs = toFeedSongs(localSongs, 'qp');
  const quickPicks = shuffle(parsedLocalSongs.slice(12, 44)).slice(0, 20);

  const seenArtist = new Set<string>();
  const topArtists: FeedArtist[] = [];
  for (const item of [...localSongs, ...localAlbums]) {
    if (!item.artistName || !item.artworkUrl100) continue;
    const primary = item.artistName.split(',')[0].split('&')[0].trim();
    const key = primary.toLowerCase();
    if (!primary || key === 'various artists' || seenArtist.has(key)) continue;
    seenArtist.add(key);
    topArtists.push({
      id: `artist-${key}`,
      name: primary,
      genre: item.genres?.[0]?.name ?? 'Music',
      artworkUrl: item.artworkUrl100.replace('100x100bb', '240x240bb'),
    });
    if (topArtists.length >= 12) break;
  }

  const freshAlbums: FeedAlbum[] = localAlbums
    .slice(12, 28)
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
        id: `fresh-${a.id ?? idx}`,
        title: cleanTitle,
        artistName: a.artistName,
        kindLabel: isSingle ? 'Single' : 'Album',
        artworkUrl: a.artworkUrl100.replace('100x100bb', '240x240bb'),
      };
    });

  const result: NewbieFeedData = {
    quickPicks: quickPicks.slice(0, 16),
    topArtists,
    globalHits: toFeedSongs(globalSongs, 'global').slice(0, 16),
    lateNight: itunesToFeedAlbums(chillAlbums, 'chill').slice(0, 10),
    energyBoost: itunesToFeedSongs(energySongs, 'energy').slice(0, 16),
    freshAlbums: freshAlbums.slice(0, 10),
    classics: itunesToFeedSongs(classicSongs, 'classic').slice(0, 16),
  };
  await setPersistentCached(feedKey, result);
  return result;
}
