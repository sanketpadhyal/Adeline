import { getCached, setCached } from '../cache/cacheKeeper';
import { detectUserCountry } from './newbieData';

export type InnertubeSong = {
  id: string;
  videoId?: string;
  name: string;
  artistName: string;
  artworkUrl: string;
};

export type InnertubeAlbum = {
  id: string;
  browseId?: string;
  title: string;
  artistName: string;
  kindLabel: 'Album' | 'Single';
  artworkUrl: string;
};

export type InnertubeArtist = {
  id: string;
  browseId?: string;
  name: string;
  genre: string;
  artworkUrl: string;
};

export type InnertubeSection = {
  title: string;
  songs: InnertubeSong[];
  albums: InnertubeAlbum[];
  artists: InnertubeArtist[];
};

type TextRun = { text?: string };
type Thumbnail = { url?: string; width?: number; height?: number };

type RawResponsiveItem = {
  playlistItemData?: { videoId?: string };
  flexColumns?: {
    musicResponsiveListItemFlexColumnRenderer?: {
      text?: { runs?: TextRun[] };
    };
  }[];
  thumbnail?: {
    musicThumbnailRenderer?: {
      thumbnail?: { thumbnails?: Thumbnail[] };
    };
  };
  navigationEndpoint?: {
    browseEndpoint?: { browseId?: string };
  };
};

type RawTwoRowItem = {
  title?: { runs?: TextRun[] };
  subtitle?: { runs?: TextRun[] };
  thumbnailRenderer?: {
    musicThumbnailRenderer?: {
      thumbnail?: { thumbnails?: Thumbnail[] };
    };
  };
  navigationEndpoint?: {
    browseEndpoint?: { browseId?: string };
    watchEndpoint?: { videoId?: string };
  };
};

type RawShelf = {
  musicCarouselShelfRenderer?: {
    header?: {
      musicCarouselShelfBasicHeaderRenderer?: {
        title?: { runs?: TextRun[] };
      };
    };
    contents?: {
      musicResponsiveListItemRenderer?: RawResponsiveItem;
      musicTwoRowItemRenderer?: RawTwoRowItem;
    }[];
  };
};

type BrowseResponse = {
  contents?: {
    singleColumnBrowseResultsRenderer?: {
      tabs?: {
        tabRenderer?: {
          content?: {
            sectionListRenderer?: {
              contents?: RawShelf[];
            };
          };
        };
      }[];
    };
  };
};

const INNERTUBE_URL = 'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false';
const CLIENT_VERSION = '1.20250310.01.00';

function runsText(runs?: TextRun[]): string {
  if (!runs) return '';
  return runs.map(r => r.text ?? '').join('').trim();
}

function sizeThumb(url: string | undefined, size: number): string {
  if (!url) return '';
  const clean = url.startsWith('//') ? `https:${url}` : url;
  if (clean.includes('googleusercontent.com') || clean.includes('ggpht.com')) {
    return clean.replace(/=w\d+-h\d+[^&]*/, `=w${size}-h${size}-l90-rj`);
  }
  return clean;
}

function pickThumb(thumbnails: Thumbnail[] | undefined, size: number): string {
  if (!thumbnails || thumbnails.length === 0) return '';
  const last = thumbnails[thumbnails.length - 1]?.url;
  return sizeThumb(last, size);
}

function parseResponsiveItem(
  item: RawResponsiveItem,
  prefix: string,
  index: number,
  isArtistShelf: boolean,
): { song?: InnertubeSong; artist?: InnertubeArtist } {
  const cols = item.flexColumns ?? [];
  const title = runsText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
  const sub = runsText(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
  if (!title) return {};

  const thumbs = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  const browseId = item.navigationEndpoint?.browseEndpoint?.browseId;
  const videoId = item.playlistItemData?.videoId;

  if (isArtistShelf) {
    return {
      artist: {
        id: `${prefix}-a-${browseId ?? index}`,
        browseId,
        name: title,
        genre: sub || 'Artist',
        artworkUrl: pickThumb(thumbs, 240),
      },
    };
  }

  return {
    song: {
      id: `${prefix}-s-${videoId ?? index}-${title}`,
      videoId,
      name: title,
      artistName: sub || 'YouTube Music',
      artworkUrl: pickThumb(thumbs, 120),
    },
  };
}

function parseTwoRowItem(
  item: RawTwoRowItem,
  prefix: string,
  index: number,
): { album?: InnertubeAlbum; song?: InnertubeSong } {
  const title = runsText(item.title?.runs);
  const sub = runsText(item.subtitle?.runs);
  if (!title) return {};

  const thumbs = item.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  const browseId = item.navigationEndpoint?.browseEndpoint?.browseId;
  const videoId = item.navigationEndpoint?.watchEndpoint?.videoId;

  if (videoId && !browseId) {
    return {
      song: {
        id: `${prefix}-sv-${videoId}`,
        videoId,
        name: title,
        artistName: sub || 'YouTube Music',
        artworkUrl: pickThumb(thumbs, 120),
      },
    };
  }

  const parts = sub.split('•').map(s => s.trim()).filter(Boolean);
  const isSingle = parts[0]?.toLowerCase() === 'single' || /\bsingle\b/i.test(sub);
  const artistName = parts.length >= 2 ? parts.slice(1).join(' • ') : parts[0] ?? 'YouTube Music';

  return {
    album: {
      id: `${prefix}-al-${browseId ?? index}-${title}`,
      browseId,
      title,
      artistName,
      kindLabel: isSingle ? 'Single' : 'Album',
      artworkUrl: pickThumb(thumbs, 240),
    },
  };
}

export async function fetchInnertubeBrowse(
  browseId: string,
  signal: AbortSignal,
  glOverride?: string,
  forceRefresh = false,
): Promise<InnertubeSection[]> {
  const country = glOverride ?? (await detectUserCountry(signal));
  const cacheKey = `yt-browse:${browseId}:${country}`;
  if (!forceRefresh) {
    const cached = getCached<InnertubeSection[]>(cacheKey);
    if (cached) return cached;
  }

  const res = await fetch(INNERTUBE_URL, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: CLIENT_VERSION,
          hl: 'en',
          gl: country.toUpperCase(),
        },
      },
      browseId,
    }),
  });

  if (!res.ok) return [];
  const data: BrowseResponse = await res.json();
  const tabs = data.contents?.singleColumnBrowseResultsRenderer?.tabs ?? [];
  const rawShelves = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];

  const sections: InnertubeSection[] = [];
  for (let sIdx = 0; sIdx < rawShelves.length; sIdx += 1) {
    const cr = rawShelves[sIdx].musicCarouselShelfRenderer;
    if (!cr) continue;
    const title = runsText(cr.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs);
    const items = cr.contents ?? [];
    if (!title || items.length === 0) continue;

    const isArtistShelf = title.toLowerCase().includes('artist');
    const songs: InnertubeSong[] = [];
    const albums: InnertubeAlbum[] = [];
    const artists: InnertubeArtist[] = [];

    for (let i = 0; i < items.length; i += 1) {
      const entry = items[i];
      if (entry.musicResponsiveListItemRenderer) {
        const parsed = parseResponsiveItem(
          entry.musicResponsiveListItemRenderer,
          `${browseId}-${sIdx}`,
          i,
          isArtistShelf,
        );
        if (parsed.song && parsed.song.artworkUrl) songs.push(parsed.song);
        if (parsed.artist && parsed.artist.artworkUrl) artists.push(parsed.artist);
      } else if (entry.musicTwoRowItemRenderer) {
        const parsed = parseTwoRowItem(
          entry.musicTwoRowItemRenderer,
          `${browseId}-${sIdx}`,
          i,
        );
        if (parsed.album && parsed.album.artworkUrl) albums.push(parsed.album);
        if (parsed.song && parsed.song.artworkUrl) songs.push(parsed.song);
      }
    }

    if (songs.length > 0 || albums.length > 0 || artists.length > 0) {
      sections.push({ title, songs, albums, artists });
    }
  }

  if (sections.length > 0) {
    setCached(cacheKey, sections, 10 * 60 * 1000);
  }
  return sections;
}
