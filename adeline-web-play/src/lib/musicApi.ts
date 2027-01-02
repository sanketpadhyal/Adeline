import type { StoredAlbum, StoredSong } from '@shared/types';
import { cleanTrackTitle, parseLrc, upgradeArtworkUrl } from '@shared/utils';
import { apiUrl } from './apiUrl';
import { getCachedApi, setCachedApi } from './db';

export type MoodId =
  | 'newbie'
  | 'workout'
  | 'feel_good'
  | 'romance'
  | 'energize'
  | 'focus'
  | 'party'
  | 'chill'
  | 'sad'
  | 'sleep'
  | 'commute'
  | 'indie'
  | 'retro'
  | 'hip_hop'
  | 'lofi'
  | 'rock'
  | 'devotional'
  | 'travel';

export const MOOD_LIST: { id: MoodId; label: string }[] = [
  { id: 'newbie', label: 'Newbie' },
  { id: 'workout', label: 'Workout' },
  { id: 'feel_good', label: 'Feel good' },
  { id: 'romance', label: 'Romance' },
  { id: 'energize', label: 'Energize' },
  { id: 'focus', label: 'Focus' },
  { id: 'party', label: 'Party' },
  { id: 'chill', label: 'Chill' },
  { id: 'sad', label: 'Sad' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'commute', label: 'Commute' },
  { id: 'indie', label: 'Indie' },
  { id: 'retro', label: 'Retro' },
  { id: 'hip_hop', label: 'Hip-hop' },
  { id: 'lofi', label: 'Lo-fi' },
  { id: 'rock', label: 'Rock' },
  { id: 'devotional', label: 'Devotional' },
  { id: 'travel', label: 'Travel' },
];

export type FeedArtist = {
  id: string;
  browseId?: string;
  name: string;
  genre: string;
  artworkUrl: string;
};

export type HomeFeedData = {
  quickPicks: StoredSong[];
  trendingSongs: StoredSong[];
  popularAlbums: StoredAlbum[];
  topArtists: FeedArtist[];
  freshAlbums: StoredAlbum[];
  classics: StoredSong[];
};

export type SearchResults = {
  songs: StoredSong[];
  videos: StoredSong[];
  albums: StoredAlbum[];
  artists: FeedArtist[];
};

export type AlbumTrack = StoredSong & {
  number: number;
  duration: string;
  durationMs: number;
};

export type ArtistDetails = {
  name: string;
  browseId: string | null;
  photoUrl: string;
  subscribers: string;
  description: string;
  songs: StoredSong[];
  albums: StoredAlbum[];
};

export type LyricsData = {
  lines: string[];
  timed: { timeMs: number; text: string }[];
  source: string | null;
};

let countryPromise: Promise<string> | null = null;

export function detectCountry(): Promise<string> {
  if (countryPromise) return countryPromise;
  countryPromise = (async () => {
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/country.json');
      if (!res.ok) return 'us';
      const data = await res.json();
      if (typeof data?.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
        return data.country.toLowerCase();
      }
    } catch {
      return 'us';
    }
    return 'us';
  })();
  return countryPromise;
}

async function innertube<T = Record<string, unknown>>(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T | null> {
  try {
    const gl = (await detectCountry()).toUpperCase();
    const res = await fetch(apiUrl(`/api/innertube?endpoint=${encodeURIComponent(endpoint)}`), {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, body, gl }),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function runsText(runs: unknown): string {
  if (!Array.isArray(runs)) return '';
  return runs.map((r: { text?: string }) => r?.text ?? '').join('').trim();
}

function bestThumb(thumbs: unknown, size = 544): string {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return '';
  const sorted = [...thumbs].sort(
    (a: { width?: number }, b: { width?: number }) => (b?.width ?? 0) - (a?.width ?? 0),
  );
  return upgradeArtworkUrl(String(sorted[0]?.url ?? ''), size);
}

type RssResult = {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
  url?: string;
  genres?: { name?: string }[];
};

async function fetchAppleRss(country: string, kind: 'songs' | 'albums', limit: number): Promise<RssResult[]> {
  try {
    let res = await fetch(`https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/${limit}/${kind}.json`);
    if (!res.ok && country !== 'us') {
      res = await fetch(`https://rss.marketingtools.apple.com/api/v2/us/music/most-played/${limit}/${kind}.json`);
    }
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.feed?.results) ? data.feed.results : [];
  } catch {
    return [];
  }
}

function parseItBrowseSections(json: Record<string, unknown> | null) {
  const songs: StoredSong[] = [];
  const albums: StoredAlbum[] = [];
  const artists: FeedArtist[] = [];

  const contents =
    (json as { contents?: { singleColumnBrowseResultsRenderer?: { tabs?: { tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }[] } } })
      ?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];

  for (const sec of contents as Record<string, unknown>[]) {
    const carousel = sec?.musicCarouselShelfRenderer as { contents?: Record<string, unknown>[] } | undefined;
    const shelf = sec?.musicShelfRenderer as { contents?: Record<string, unknown>[] } | undefined;
    const items = carousel?.contents ?? shelf?.contents ?? [];

    for (const item of items) {
      const resp = item?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
      if (resp) {
        const flex = (resp.flexColumns as { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: unknown } } }[]) ?? [];
        const title = runsText(flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
        const sub = runsText(flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
        const vid =
          (resp.playlistItemData as { videoId?: string })?.videoId ??
          (resp.overlay as { musicItemThumbnailOverlayRenderer?: { content?: { musicPlayButtonRenderer?: { playNavigationEndpoint?: { watchEndpoint?: { videoId?: string } } } } } })
            ?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
        const thumbs = (resp.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        const art = bestThumb(thumbs, 544);
        if (vid && title) {
          songs.push({
            id: vid,
            videoId: vid,
            title,
            artistName: sub.split('•')[0]?.trim() || 'Unknown Artist',
            artworkUrl: art,
          });
        }
      }

      const two = item?.musicTwoRowItemRenderer as Record<string, unknown> | undefined;
      if (two) {
        const title = runsText((two.title as { runs?: unknown })?.runs);
        const subtitle = runsText((two.subtitle as { runs?: unknown })?.runs);
        const thumbs = (two.thumbnailRenderer as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        const art = bestThumb(thumbs, 544);
        const nav = two.navigationEndpoint as { browseEndpoint?: { browseId?: string }; watchEndpoint?: { videoId?: string } } | undefined;
        const vid = nav?.watchEndpoint?.videoId;
        const browseId = nav?.browseEndpoint?.browseId;

        if (vid && title) {
          songs.push({
            id: vid,
            videoId: vid,
            title,
            artistName: subtitle.split('•')[0]?.trim() || 'Unknown Artist',
            artworkUrl: art,
          });
        } else if (browseId && title) {
          if (browseId.startsWith('UC')) {
            artists.push({
              id: browseId,
              browseId,
              name: title,
              genre: subtitle || 'Artist',
              artworkUrl: art,
            });
          } else if (browseId.startsWith('MPRE') || browseId.startsWith('VL') || browseId.startsWith('OLAK')) {
            albums.push({
              id: browseId,
              browseId,
              title,
              artistName: subtitle.split('•').pop()?.trim() || subtitle || 'Various Artists',
              kindLabel: subtitle.toLowerCase().includes('single') ? 'Single' : 'Album',
              artworkUrl: art,
            });
          }
        }
      }
    }
  }

  return { songs, albums, artists };
}

export async function fetchHomeFeed(): Promise<HomeFeedData> {
  const cached = await getCachedApi<HomeFeedData>('home_feed_v2');
  if (cached) return cached;

  const country = await detectCountry();
  const [rssSongs, rssAlbums, itHome] = await Promise.all([
    fetchAppleRss(country, 'songs', 24),
    fetchAppleRss(country, 'albums', 20),
    innertube('browse', { browseId: 'FEmusic_home' }),
  ]);

  const parsedIt = parseItBrowseSections(itHome);

  const mappedRssSongs: StoredSong[] = rssSongs
    .filter((item) => item.name && item.artistName)
    .map((item) => ({
      id: `rss-${item.id ?? item.name}`,
      title: item.name ?? '',
      artistName: item.artistName ?? '',
      artworkUrl: upgradeArtworkUrl(item.artworkUrl100, 544),
    }));

  const mappedRssAlbums: StoredAlbum[] = rssAlbums
    .filter((item) => item.name && item.artistName)
    .map((item) => ({
      id: `rss-alb-${item.id ?? item.name}`,
      title: item.name ?? '',
      artistName: item.artistName ?? '',
      kindLabel: 'Album',
      artworkUrl: upgradeArtworkUrl(item.artworkUrl100, 544),
      externalUrl: item.url,
    }));

  const artistSeen = new Set<string>();
  const topArtists: FeedArtist[] = [];
  for (const a of parsedIt.artists) {
    if (!artistSeen.has(a.name.toLowerCase())) {
      artistSeen.add(a.name.toLowerCase());
      topArtists.push(a);
    }
  }
  for (const s of rssSongs) {
    const name = s.artistName?.trim();
    if (name && !artistSeen.has(name.toLowerCase())) {
      artistSeen.add(name.toLowerCase());
      topArtists.push({
        id: `art-${name.toLowerCase().replace(/\s+/g, '-')}`,
        name,
        genre: s.genres?.[0]?.name ?? 'Music',
        artworkUrl: upgradeArtworkUrl(s.artworkUrl100, 544),
      });
    }
    if (topArtists.length >= 14) break;
  }

  const [extraHits, extraAlbums, extraClassics] = await Promise.all([
    searchMusic('trending songs global bollywood hits').catch(() => ({ songs: [], videos: [], albums: [], artists: [] })),
    searchMusic('popular new music albums singles').catch(() => ({ songs: [], videos: [], albums: [], artists: [] })),
    searchMusic('evergreen classic romantic hits').catch(() => ({ songs: [], videos: [], albums: [], artists: [] })),
  ]);

  const seenSong = new Set<string>();
  const dedupeSongs = (list: StoredSong[]) =>
    list.filter((s) => {
      const k = `${s.title.toLowerCase()}|${s.artistName.toLowerCase()}`;
      if (!s.title || seenSong.has(k)) return false;
      seenSong.add(k);
      return true;
    });

  const seenAlbum = new Set<string>();
  const dedupeAlbums = (list: StoredAlbum[]) =>
    list.filter((a) => {
      const k = `${a.title.toLowerCase()}|${a.artistName.toLowerCase()}`;
      if (!a.title || seenAlbum.has(k)) return false;
      seenAlbum.add(k);
      return true;
    });

  const allSongs = dedupeSongs([
    ...parsedIt.songs,
    ...mappedRssSongs,
    ...extraHits.songs,
    ...extraClassics.songs,
  ]);
  const allAlbums = dedupeAlbums([
    ...parsedIt.albums,
    ...mappedRssAlbums,
    ...extraAlbums.albums,
    ...extraHits.albums,
  ]);

  for (const a of [...extraHits.artists, ...extraAlbums.artists, ...extraClassics.artists]) {
    if (!artistSeen.has(a.name.toLowerCase())) {
      artistSeen.add(a.name.toLowerCase());
      topArtists.push(a);
    }
  }

  const feed: HomeFeedData = {
    quickPicks: allSongs.slice(0, 24),
    trendingSongs: allSongs.slice(0, 24),
    popularAlbums: allAlbums.slice(0, 18),
    topArtists: topArtists.slice(0, 18),
    freshAlbums: allAlbums.slice(Math.min(6, Math.max(0, allAlbums.length - 12)), 28),
    classics: allSongs.slice(12, 36),
  };

  if (feed.quickPicks.length > 0 || feed.trendingSongs.length > 0) {
    void setCachedApi('home_feed_v2', feed, 15 * 60 * 1000);
  }
  return feed;
}

const MOOD_QUERIES: Record<Exclude<MoodId, 'newbie'>, string> = {
  workout: 'workout gym hits',
  feel_good: 'feel good happy pop',
  romance: 'romantic love songs',
  energize: 'high energy dance hits',
  focus: 'deep focus instrumental ambient',
  party: 'party dance club hits',
  chill: 'chill vibes relax music',
  sad: 'sad acoustic ballads',
  sleep: 'sleep ambient calm piano',
  commute: 'road trip drive hits',
  indie: 'indie alternative hits',
  retro: 'retro 80s 90s classic hits',
  hip_hop: 'hip hop rap hits',
  lofi: 'lofi hip hop beats',
  rock: 'rock anthems hits',
  devotional: 'devotional peaceful chants',
  travel: 'travel acoustic indie',
};

export async function fetchMoodFeed(mood: Exclude<MoodId, 'newbie'>): Promise<{ songs: StoredSong[]; albums: StoredAlbum[] }> {
  const cacheKey = `mood_${mood}_v2`;
  const cached = await getCachedApi<{ songs: StoredSong[]; albums: StoredAlbum[] }>(cacheKey);
  if (cached) return cached;

  const query = MOOD_QUERIES[mood];
  const [primary, secondary] = await Promise.all([
    searchMusic(query),
    searchMusic(`${query} top hits hindi english`).catch(() => ({ songs: [], videos: [], albums: [], artists: [] })),
  ]);

  const seenSongs = new Set<string>();
  const songs = [...primary.songs, ...secondary.songs].filter((s) => {
    const k = `${s.title.toLowerCase()}|${s.artistName.toLowerCase()}`;
    if (!s.title || seenSongs.has(k)) return false;
    seenSongs.add(k);
    return true;
  });

  const seenAlbums = new Set<string>();
  const albums = [...primary.albums, ...secondary.albums].filter((a) => {
    const k = `${a.title.toLowerCase()}|${a.artistName.toLowerCase()}`;
    if (!a.title || seenAlbums.has(k)) return false;
    seenAlbums.add(k);
    return true;
  });

  const data = {
    songs: songs.slice(0, 36),
    albums: albums.slice(0, 18),
  };
  if (data.songs.length > 0) {
    void setCachedApi(cacheKey, data, 20 * 60 * 1000);
  }
  return data;
}

const searchFilterParams = {
  songs: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
  videos: 'EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D',
  albums: 'EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D',
  artists: 'EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D',
};

export type SearchCategory = keyof typeof searchFilterParams;
type SearchPage = { results: SearchResults; continuation?: string };

type SearchShelf = {
  title?: { runs?: unknown };
  contents?: Record<string, unknown>[];
  continuations?: { nextContinuationData?: { continuation?: string } }[];
};

type SearchSection = {
  musicCardShelfRenderer?: Record<string, unknown>;
  musicShelfRenderer?: SearchShelf;
  itemSectionRenderer?: SearchShelf;
};

type SearchResponse = {
  contents?: { tabbedSearchResultsRenderer?: { tabs?: { tabRenderer?: {
    content?: { sectionListRenderer?: { contents?: SearchSection[] } };
  } }[] } };
  continuationContents?: { musicShelfContinuation?: SearchShelf };
  onResponseReceivedActions?: { appendContinuationItemsAction?: {
    continuationItems?: Record<string, unknown>[];
  } }[];
};

export async function searchMusic(query: string, signal?: AbortSignal): Promise<SearchResults> {
  const clean = query.trim();
  if (!clean) return { songs: [], videos: [], albums: [], artists: [] };
  const json = await innertube<SearchResponse>('search', { query: clean }, signal);
  return parseSearchPage(json).results;
}

export async function searchMusicPage(
  query: string, category: SearchCategory, continuation: string | undefined, signal: AbortSignal,
): Promise<SearchPage> {
  const params = new URLSearchParams({ endpoint: 'search' });
  if (continuation) params.set('continuation', continuation);
  const response = await fetch(apiUrl(`/api/innertube?${params}`), {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: 'search',
      gl: (await detectCountry()).toUpperCase(),
      body: continuation ? {} : { query, params: searchFilterParams[category] },
    }),
  });
  if (!response.ok) throw new Error('Search page could not load');
  return parseSearchPage(await response.json() as SearchResponse, category);
}

function parseSearchPage(json: SearchResponse | null, category?: SearchCategory): SearchPage {
  const songs: StoredSong[] = [];
  const videos: StoredSong[] = [];
  const albums: StoredAlbum[] = [];
  const artists: FeedArtist[] = [];
  let continuation: string | undefined;

  const sections = [...(json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]
    ?.tabRenderer?.content?.sectionListRenderer?.contents ?? [])];
  const continuedShelf = json?.continuationContents?.musicShelfContinuation;
  if (continuedShelf) sections.push({ musicShelfRenderer: continuedShelf });
  for (const action of json?.onResponseReceivedActions ?? []) {
    const contents = action.appendContinuationItemsAction?.continuationItems;
    if (contents) sections.push({ musicShelfRenderer: { contents } });
  }

  for (const sec of sections) {
    const card = sec.musicCardShelfRenderer;
    if (card) {
      const titleRuns = (card.title as { runs?: { text?: string; navigationEndpoint?: { watchEndpoint?: { videoId?: string }; browseEndpoint?: { browseId?: string } } }[] })?.runs;
      const title = runsText(titleRuns);
      const subtitle = runsText((card.subtitle as { runs?: unknown })?.runs);
      const art = bestThumb((card.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails, 544);
      const nav = (card.onTap ?? titleRuns?.[0]?.navigationEndpoint) as { watchEndpoint?: { videoId?: string }; browseEndpoint?: { browseId?: string } } | undefined;
      if (nav?.watchEndpoint?.videoId && title) {
        (category === 'videos' ? videos : songs).push({
          id: nav.watchEndpoint.videoId,
          videoId: nav.watchEndpoint.videoId,
          title,
          artistName: subtitle.split('•').slice(1).join('•').trim() || subtitle,
          artworkUrl: art,
        });
      } else if (nav?.browseEndpoint?.browseId?.startsWith('UC') && title) {
        artists.push({
          id: nav.browseEndpoint.browseId,
          browseId: nav.browseEndpoint.browseId,
          name: title,
          genre: subtitle,
          artworkUrl: art,
        });
      }
    }

    const shelf = sec.musicShelfRenderer ?? sec.itemSectionRenderer;
    if (!shelf?.contents) continue;
    const shelfTitle = runsText(shelf.title?.runs).toLowerCase();
    continuation ??= shelf.continuations?.[0]?.nextContinuationData?.continuation;

    for (const entry of shelf.contents) {
      const next = entry.continuationItemRenderer as {
        continuationEndpoint?: { continuationCommand?: { token?: string } };
      } | undefined;
      continuation ??= next?.continuationEndpoint?.continuationCommand?.token;
      const r = entry?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
      if (!r) continue;
      const flex = (r.flexColumns as { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: { text?: string; navigationEndpoint?: { watchEndpoint?: { videoId?: string }; browseEndpoint?: { browseId?: string } } }[] } } }[]) ?? [];
      const titleRuns = flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
      const title = runsText(titleRuns);
      const sub = runsText(flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const art = bestThumb((r.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails, 544);
      const nav = (
        r.navigationEndpoint ??
        titleRuns?.[0]?.navigationEndpoint ??
        (r.overlay as { musicItemThumbnailOverlayRenderer?: { content?: { musicPlayButtonRenderer?: { playNavigationEndpoint?: unknown } } } })?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
      ) as {
        watchEndpoint?: { videoId?: string };
        browseEndpoint?: { browseId?: string };
      } | undefined;
      const vid = (r.playlistItemData as { videoId?: string })?.videoId ?? nav?.watchEndpoint?.videoId;
      const browseId = nav?.browseEndpoint?.browseId;

      if (vid && title) {
        const entrySong: StoredSong = {
          id: vid,
          videoId: vid,
          title,
          artistName: sub.split('•').find((p) => !/^\d+:\d+$/.test(p.trim()) && !/^(song|video)$/i.test(p.trim()))?.trim() || sub.split('•')[0]?.trim() || 'Unknown Artist',
          artworkUrl: art,
        };
        if (category === 'videos' || shelfTitle.includes('video')) {
          videos.push(entrySong);
        } else {
          songs.push(entrySong);
        }
      } else if (browseId && title) {
        if (browseId.startsWith('UC')) {
          artists.push({
            id: browseId,
            browseId,
            name: title,
            genre: sub || 'Artist',
            artworkUrl: art,
          });
        } else if (browseId.startsWith('MPRE') || browseId.startsWith('OLAK')) {
          albums.push({
            id: browseId,
            browseId,
            title,
            artistName: sub.split('•')[1]?.trim() || sub.split('•')[0]?.trim() || 'Unknown Artist',
            kindLabel: sub.toLowerCase().includes('single') ? 'Single' : sub.toLowerCase().includes('ep') ? 'EP' : 'Album',
            artworkUrl: art,
          });
        }
      }
    }
  }

  return {
    results: {
      songs: uniqueSearchItems(songs),
      videos: uniqueSearchItems(videos),
      albums: uniqueSearchItems(albums),
      artists: uniqueSearchItems(artists),
    },
    continuation,
  };
}

export function uniqueSearchItems<T extends { id: string; videoId?: string; browseId?: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const id = item.videoId ?? item.browseId ?? item.id;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export async function fetchSearchSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  const clean = query.trim();
  if (!clean) return [];
  const json = await innertube<Record<string, unknown>>('music/get_search_suggestions', { input: clean }, signal);
  const queries: string[] = [];
  const contents = (json as { contents?: { searchSuggestionsSectionRenderer?: { contents?: unknown[] } }[] })?.contents ?? [];
  for (const sec of contents) {
    const items = sec?.searchSuggestionsSectionRenderer?.contents ?? [];
    for (const item of items as { searchSuggestionRenderer?: { suggestion?: { runs?: unknown } } }[]) {
      const text = runsText(item?.searchSuggestionRenderer?.suggestion?.runs);
      if (text) queries.push(text);
    }
  }
  return queries.slice(0, 6);
}

export async function resolveVideoIdForSong(song: StoredSong): Promise<string | null> {
  if (song.videoId) return song.videoId;
  const cacheKey = `vid_${song.title}_${song.artistName}`.toLowerCase();
  const cached = await getCachedApi<string>(cacheKey);
  if (cached) return cached;

  const results = await searchMusic(`${cleanTrackTitle(song.title)} ${song.artistName}`);
  const match = results.songs[0] ?? results.videos[0];
  if (match?.videoId) {
    void setCachedApi(cacheKey, match.videoId, 24 * 60 * 60 * 1000);
    return match.videoId;
  }
  return null;
}

export async function fetchAlbumTracks(album: StoredAlbum): Promise<AlbumTrack[]> {
  let browseId = album.browseId;
  if (!browseId) {
    const res = await searchMusic(`${album.title} ${album.artistName}`);
    browseId = res.albums[0]?.browseId;
  }
  if (!browseId) {
    const res = await searchMusic(`${album.title} ${album.artistName}`);
    return res.songs.slice(0, 12).map((s, idx) => ({
      ...s,
      number: idx + 1,
      duration: '3:30',
      durationMs: 210_000,
    }));
  }

  const json = await innertube<Record<string, unknown>>('browse', { browseId });
  if (!json) return [];

  const sections =
    (json as { contents?: { twoColumnBrowseResultsRenderer?: { secondaryContents?: { sectionListRenderer?: { contents?: unknown[] } } }; singleColumnBrowseResultsRenderer?: { tabs?: { tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }[] } } })
      ?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer?.contents ??
    (json as { contents?: { singleColumnBrowseResultsRenderer?: { tabs?: { tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }[] } } })
      ?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ??
    [];

  const tracks: AlbumTrack[] = [];
  const seen = new Set<string>();

  for (const sec of sections as Record<string, unknown>[]) {
    const shelf = (sec?.musicShelfRenderer ?? sec?.musicPlaylistShelfRenderer) as { contents?: Record<string, unknown>[] } | undefined;
    if (!shelf?.contents) continue;
    for (const entry of shelf.contents) {
      const r = entry?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
      if (!r) continue;
      const flex = (r.flexColumns as { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: unknown } } }[]) ?? [];
      const fixed = (r.fixedColumns as { musicResponsiveListItemFixedColumnRenderer?: { text?: { runs?: unknown } } }[]) ?? [];
      const name = runsText(flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const subText = runsText(flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const durText = runsText(fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs) || (subText.match(/(\d+:\d{2})/)?.[1] ?? '0:00');
      const vid =
        (r.playlistItemData as { videoId?: string })?.videoId ??
        (r.overlay as { musicItemThumbnailOverlayRenderer?: { content?: { musicPlayButtonRenderer?: { playNavigationEndpoint?: { watchEndpoint?: { videoId?: string } } } } } })
          ?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (!name || !vid || seen.has(vid)) continue;
      seen.add(vid);
      const thumbs = (r.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails;
      const m = durText.match(/(\d+):(\d{2})/);
      const durationMs = m ? (Number(m[1]) * 60 + Number(m[2])) * 1000 : 0;
      tracks.push({
        id: vid,
        videoId: vid,
        number: tracks.length + 1,
        title: name,
        artistName: subText.split('•')[0]?.trim() || album.artistName,
        duration: durText,
        durationMs,
        artworkUrl: bestThumb(thumbs, 544) || album.artworkUrl,
      });
    }
  }
  return tracks;
}

export async function fetchArtistDetails(artistName: string, knownBrowseId?: string): Promise<ArtistDetails | null> {
  let browseId = knownBrowseId ?? null;
  let photoUrl = '';
  let subscribers = '';
  let foundName = artistName;

  if (!browseId) {
    const res = await searchMusic(artistName);
    const match = res.artists[0];
    if (match?.browseId) {
      browseId = match.browseId;
      photoUrl = match.artworkUrl;
      subscribers = match.genre;
      foundName = match.name;
    }
  }

  if (!browseId) return null;

  const json = await innertube<Record<string, unknown>>('browse', { browseId });
  if (!json) {
    return { name: foundName, browseId, photoUrl, subscribers, description: '', songs: [], albums: [] };
  }

  const header = (json as { header?: { musicImmersiveHeaderRenderer?: Record<string, unknown>; musicVisualHeaderRenderer?: Record<string, unknown> } })?.header?.musicImmersiveHeaderRenderer ??
    (json as { header?: { musicVisualHeaderRenderer?: Record<string, unknown> } })?.header?.musicVisualHeaderRenderer;

  if (header) {
    const thumbs = (header.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })?.musicThumbnailRenderer?.thumbnail?.thumbnails;
    const hArt = bestThumb(thumbs, 900);
    if (hArt) photoUrl = hArt;
    foundName = runsText((header.title as { runs?: unknown })?.runs) || foundName;
    subscribers = runsText((header.subscriptionButton as { subscribeButtonRenderer?: { subscriberCountText?: { runs?: unknown } } })?.subscribeButtonRenderer?.subscriberCountText?.runs) || subscribers;
  }

  const parsed = parseItBrowseSections(json);
  return {
    name: foundName,
    browseId,
    photoUrl,
    subscribers,
    description: runsText((header?.description as { runs?: unknown })?.runs),
    songs: parsed.songs.slice(0, 15),
    albums: parsed.albums.slice(0, 12),
  };
}

export async function fetchUpNextQueue(videoId: string): Promise<{ queue: StoredSong[]; lyricsBrowseId: string | null }> {
  const json = await innertube<Record<string, unknown>>('next', {
    videoId,
    playlistId: `RDAMVM${videoId}`,
    isAudioOnly: true,
  });
  if (!json) return { queue: [], lyricsBrowseId: null };

  const tabs =
    (json as { contents?: { singleColumnMusicWatchNextResultsRenderer?: { tabbedRenderer?: { watchNextTabbedResultsRenderer?: { tabs?: unknown[] } } } } })
      ?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs ?? [];

  const queue: StoredSong[] = [];
  let lyricsBrowseId: string | null = null;

  for (const t of tabs as { tabRenderer?: { title?: string; endpoint?: { browseEndpoint?: { browseId?: string } }; content?: { musicQueueRenderer?: { content?: { playlistPanelRenderer?: { contents?: unknown[] } } } } } }[]) {
    const tr = t?.tabRenderer;
    if (!tr) continue;
    if (tr.title?.toLowerCase() === 'lyrics') {
      lyricsBrowseId = tr.endpoint?.browseEndpoint?.browseId ?? null;
    }
    const items = tr.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents ?? [];
    for (const item of items as { playlistPanelVideoRenderer?: Record<string, unknown> }[]) {
      const r = item?.playlistPanelVideoRenderer;
      const vid = r?.videoId as string | undefined;
      if (!vid) continue;
      const title = runsText((r?.title as { runs?: unknown })?.runs);
      const artistName = runsText((r?.shortBylineText as { runs?: unknown })?.runs);
      const art = bestThumb((r?.thumbnail as { thumbnails?: unknown })?.thumbnails, 544);
      if (title) {
        queue.push({
          id: vid,
          videoId: vid,
          title,
          artistName: artistName || 'Unknown Artist',
          artworkUrl: art,
        });
      }
    }
  }

  return { queue, lyricsBrowseId };
}

export async function fetchLyrics(
  title: string,
  artistName: string,
  durationSec?: number,
  lyricsBrowseId?: string | null,
): Promise<LyricsData | null> {
  const cleanTitle = cleanTrackTitle(title);
  const primaryArtist = artistName.split(/[,&•]/)[0]?.trim() || artistName.trim();

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: primaryArtist,
    });
    if (durationSec && durationSec > 10) {
      params.set('duration', String(Math.round(durationSec)));
    }
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.syncedLyrics === 'string' && data.syncedLyrics.trim()) {
        const parsed = parseLrc(data.syncedLyrics);
        if (parsed.timed.length > 0) {
          return { lines: parsed.lines, timed: parsed.timed, source: 'Synced via LRCLIB' };
        }
      }
      if (typeof data?.plainLyrics === 'string' && data.plainLyrics.trim()) {
        return {
          lines: data.plainLyrics.split('\n').map((l: string) => l.trim()).filter(Boolean),
          timed: [],
          source: 'LRCLIB',
        };
      }
    }

    const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}`);
    if (searchRes.ok) {
      const list = await searchRes.json();
      if (Array.isArray(list)) {
        for (const item of list) {
          if (typeof item?.syncedLyrics === 'string' && item.syncedLyrics.trim()) {
            const parsed = parseLrc(item.syncedLyrics);
            if (parsed.timed.length > 0) {
              return { lines: parsed.lines, timed: parsed.timed, source: 'Synced via LRCLIB' };
            }
          }
        }
      }
    }
  } catch {
  }

  if (lyricsBrowseId) {
    const json = await innertube<Record<string, unknown>>('browse', { browseId: lyricsBrowseId });
    const contents = (json as { contents?: { sectionListRenderer?: { contents?: unknown[] } } })?.contents?.sectionListRenderer?.contents ?? [];
    for (const sec of contents as Record<string, unknown>[]) {
      const timedRenderer = sec?.musicTimedLyricsRenderer as { timedLyricsData?: { lyricLine?: string; cueRange?: { startTimeMilliseconds?: number } }[]; sourceMessage?: string } | undefined;
      if (timedRenderer?.timedLyricsData?.length) {
        const timed: { timeMs: number; text: string }[] = [];
        const lines: string[] = [];
        for (const item of timedRenderer.timedLyricsData) {
          const text = String(item?.lyricLine ?? '').trim();
          const timeMs = Number(item?.cueRange?.startTimeMilliseconds ?? 0);
          if (text) {
            lines.push(text);
            timed.push({ timeMs, text });
          }
        }
        if (lines.length > 0) {
          return { lines, timed, source: timedRenderer.sourceMessage ?? null };
        }
      }
      const shelf = sec?.musicDescriptionShelfRenderer as { description?: { runs?: unknown }; footer?: { runs?: unknown } } | undefined;
      if (shelf) {
        const lines = runsText(shelf.description?.runs).split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          return { lines, timed: [], source: runsText(shelf.footer?.runs) || null };
        }
      }
    }
  }

  return null;
}
