import type { InnertubeSong } from '../dashboard/innertube';

export type LyricsData = {
  lines: string[];
  timed: { timeMs: number; text: string }[];
  source: string | null;
};

export type ArtistDetails = {
  name: string;
  browseId: string | null;
  photoUrl: string;
  subscribers: string;
  description: string;
  songs: InnertubeSong[];
};

const YTM_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20241127.01.00',
    hl: 'en',
    gl: 'US',
  },
};

function runsText(runs?: { text?: string }[]): string {
  return runs?.map(r => r.text ?? '').join('').trim() ?? '';
}

function upgradeThumb(url?: string, size = 720): string {
  if (!url) return '';
  const clean = url.startsWith('//') ? `https:${url}` : url;
  if (clean.includes('googleusercontent.com') || clean.includes('ggpht.com')) {
    return clean.replace(/=w\d+-h\d+[^&]*/, `=w${size}-h${size}-l90-rj`);
  }
  return clean;
}

function parseLrc(lrc: string): { lines: string[]; timed: { timeMs: number; text: string }[] } {
  const lines: string[] = [];
  const timed: { timeMs: number; text: string }[] = [];
  const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of lrc.split('\n')) {
    const matches = [...rawLine.matchAll(tagRe)];
    if (matches.length === 0) continue;
    const text = rawLine.replace(tagRe, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const min = Number(m[1] ?? 0);
      const sec = Number(m[2] ?? 0);
      const fracRaw = m[3] ?? '0';
      const ms = fracRaw.length === 3 ? Number(fracRaw) : Number(fracRaw.padEnd(2, '0')) * 10;
      const timeMs = (min * 60 + sec) * 1000 + ms;
      timed.push({ timeMs, text });
    }
  }
  timed.sort((a, b) => a.timeMs - b.timeMs);
  for (const item of timed) lines.push(item.text);
  return { lines, timed };
}

function cleanTrackTitle(title: string): string {
  return title
    .replace(/\(From\s+"[^"]*"\)/gi, '')
    .replace(/\(feat\.[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
}

export async function fetchSyncedLyricsLrc(
  title: string,
  artistName: string,
  durationSec?: number,
  signal?: AbortSignal,
): Promise<LyricsData | null> {
  const cleanTitle = cleanTrackTitle(title);
  const primaryArtist = artistName.split(/[,&•]/)[0]?.trim() || artistName.trim();
  if (!cleanTitle) return null;
  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: primaryArtist,
    });
    if (durationSec && durationSec > 10) {
      params.set('duration', String(Math.round(durationSec)));
    }
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.syncedLyrics === 'string' && data.syncedLyrics.trim()) {
        const parsed = parseLrc(data.syncedLyrics);
        if (parsed.timed.length > 0) {
          return { lines: parsed.lines, timed: parsed.timed, source: 'Synced via LRCLIB' };
        }
      }
    }
    const searchRes = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}`,
      { signal },
    );
    if (!searchRes.ok) return null;
    const list = await searchRes.json();
    if (!Array.isArray(list)) return null;
    for (const item of list) {
      if (typeof item?.syncedLyrics === 'string' && item.syncedLyrics.trim()) {
        const parsed = parseLrc(item.syncedLyrics);
        if (parsed.timed.length > 0) {
          return { lines: parsed.lines, timed: parsed.timed, source: 'Synced via LRCLIB' };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchSongLyrics(
  lyricsBrowseId: string,
  signal?: AbortSignal,
): Promise<LyricsData | null> {
  if (!lyricsBrowseId) return null;
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
      },
      body: JSON.stringify({
        browseId: lyricsBrowseId,
        context: YTM_CONTEXT,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const contents = data?.contents?.sectionListRenderer?.contents ?? [];
    for (const section of contents) {
      const timedRenderer = section?.musicTimedLyricsRenderer;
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
          return {
            lines,
            timed,
            source: timedRenderer?.sourceMessage ?? null,
          };
        }
      }
      const shelf = section?.musicDescriptionShelfRenderer;
      if (shelf) {
        const rawText = runsText(shelf?.description?.runs);
        const lines = rawText
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        if (lines.length > 0) {
          return {
            lines,
            timed: [],
            source: runsText(shelf?.footer?.runs) || null,
          };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchArtistDetails(
  artistName: string,
  signal?: AbortSignal,
): Promise<ArtistDetails | null> {
  const primaryArtist = artistName.split(/[,&•]/)[0]?.trim() || artistName.trim();
  if (!primaryArtist) return null;
  try {
    const searchRes = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
      },
      body: JSON.stringify({
        query: primaryArtist,
        params: 'EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D',
        context: YTM_CONTEXT,
      }),
    });
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const sections =
      searchData?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents ?? [];

    let browseId: string | null = null;
    let photoUrl = '';
    let subscribers = '';
    let foundName = primaryArtist;

    for (const sec of sections) {
      const items = sec?.musicShelfRenderer?.contents ?? [];
      for (const item of items) {
        const r = item?.musicResponsiveListItemRenderer;
        const id = r?.navigationEndpoint?.browseEndpoint?.browseId;
        if (id && String(id).startsWith('UC')) {
          browseId = id;
          const thumbs = r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
          photoUrl = upgradeThumb(thumbs[thumbs.length - 1]?.url, 720);
          foundName = runsText(r?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs) || primaryArtist;
          subscribers = runsText(r?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
          break;
        }
      }
      if (browseId) break;
    }

    if (!browseId) return null;

    const browseRes = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
      },
      body: JSON.stringify({
        browseId,
        context: YTM_CONTEXT,
      }),
    });
    if (!browseRes.ok) {
      return {
        name: foundName,
        browseId,
        photoUrl,
        subscribers,
        description: '',
        songs: [],
      };
    }

    const browseData = await browseRes.json();
    const header =
      browseData?.header?.musicImmersiveHeaderRenderer ??
      browseData?.header?.musicVisualHeaderRenderer;
    const headerThumbs = header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
    if (headerThumbs.length > 0) {
      photoUrl = upgradeThumb(headerThumbs[headerThumbs.length - 1]?.url, 900);
    }
    const headerDesc = runsText(header?.description?.runs);
    const subCount =
      runsText(header?.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText?.runs) ||
      subscribers;

    const songs: InnertubeSong[] = [];
    const browseSections =
      browseData?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents ?? [];

    for (const sec of browseSections) {
      const shelfItems = sec?.musicShelfRenderer?.contents ?? [];
      for (const item of shelfItems) {
        const r = item?.musicResponsiveListItemRenderer;
        const vid =
          r?.playlistItemData?.videoId ??
          r?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
        if (!vid) continue;
        const title = runsText(r?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
        const artist = runsText(r?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs) || foundName;
        const thumbs = r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
        const art = upgradeThumb(thumbs[thumbs.length - 1]?.url, 544);
        if (title) {
          songs.push({
            id: `artist-${vid}`,
            videoId: vid,
            name: title,
            artistName: artist.split('•')[0]?.trim() || foundName,
            artworkUrl: art,
          });
        }
        if (songs.length >= 10) break;
      }
      if (songs.length >= 10) break;
    }

    return {
      name: foundName,
      browseId,
      photoUrl,
      subscribers: subCount,
      description: headerDesc,
      songs,
    };
  } catch {
    return null;
  }
}
