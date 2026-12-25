import type { FeedAlbum } from '../dashboard/newbieData';

export type YTSearchTrack = {
  id: string;
  videoId: string;
  title: string;
  artistName: string;
  subtitle: string;
  artworkUrl: string;
  externalUrl: string;
};

export type YTSearchArtist = {
  id: string;
  name: string;
  subtitle: string;
  artworkUrl: string;
  externalUrl: string;
};

export type YTSearchSummary = {
  topArtist: YTSearchArtist | null;
  topTracks: YTSearchTrack[];
  tracks: YTSearchTrack[];
  albums: FeedAlbum[];
  artists: YTSearchArtist[];
};

export type YTSearchAll = {
  tracks: YTSearchTrack[];
  videos: YTSearchTrack[];
  albums: FeedAlbum[];
  artists: YTSearchArtist[];
  topArtist: YTSearchArtist | null;
};

export type YTSearchSuggestions = {
  queries: string[];
  recommendedTracks: YTSearchTrack[];
  recommendedAlbums: FeedAlbum[];
  recommendedArtists: YTSearchArtist[];
};

export type YTSearchFilter = 'song' | 'video' | 'album' | 'artist';

const SEARCH_FILTER_PARAMS: Record<YTSearchFilter, string> = {
  song: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
  video: 'EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D',
  album: 'EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D',
  artist: 'EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D',
};

const WEB_REMIX_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
};

function bestThumb(thumbs: unknown): string {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return '';
  const sorted = [...thumbs].sort(
    (a: { width?: number }, b: { width?: number }) => (b?.width ?? 0) - (a?.width ?? 0),
  );
  const url = String(sorted[0]?.url ?? '');
  return url
    .replace(/=w\d+-h\d+[^&]*/, '=w544-h544-l90-rj')
    .replace(/=s\d+[^&]*/, '=s544-l90-rj');
}

function joinRuns(runs: unknown): string {
  if (!Array.isArray(runs)) return '';
  return runs.map((r: { text?: string }) => r?.text ?? '').join('').trim();
}

function parseResponsiveItem(item: Record<string, any>) {
  const flex = item?.flexColumns;
  const titleRuns = flex?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const subRuns = flex?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const title = joinRuns(titleRuns);
  const subtitle = joinRuns(subRuns);
  const thumbs = item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  const artworkUrl = bestThumb(thumbs);
  const nav = item?.navigationEndpoint ?? titleRuns?.[0]?.navigationEndpoint;
  const videoId =
    item?.playlistItemData?.videoId ??
    nav?.watchEndpoint?.videoId ??
    item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ??
    '';
  const browseId = nav?.browseEndpoint?.browseId ?? '';
  const pageType =
    nav?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType ?? '';
  const subParts = subtitle.split('•').map(s => s.trim()).filter(Boolean);
  const artistName =
    subParts.find(
      p => !/^(song|track|video|album|single|ep|artist|\d+:\d+|[\d.]+[kmb]?\s*plays?)$/i.test(p),
    ) ?? subParts[0] ?? '';
  return { title, subtitle, artworkUrl, videoId, browseId, pageType, artistName };
}

export async function searchYouTubeMusicSummary(
  query: string,
  signal?: AbortSignal,
  filter?: YTSearchFilter,
): Promise<YTSearchSummary> {
  const empty: YTSearchSummary = {
    topArtist: null,
    topTracks: [],
    tracks: [],
    albums: [],
    artists: [],
  };
  const trimmed = query.trim();
  if (!trimmed) return empty;

  const res = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    signal,
    headers: WEB_REMIX_HEADERS,
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20250101.01.00',
          hl: 'en',
          gl: 'IN',
        },
      },
      query: trimmed,
      ...(filter ? { params: SEARCH_FILTER_PARAMS[filter] } : {}),
    }),
  });
  if (!res.ok) throw new Error(`YouTube Music search failed with HTTP ${res.status}`);

  const json = await res.json();
  const sections: any[] =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ??
    json?.contents?.sectionListRenderer?.contents ?? [];

  let topArtist: YTSearchArtist | null = null;
  const topTracks: YTSearchTrack[] = [];
  const tracks: YTSearchTrack[] = [];
  const albums: FeedAlbum[] = [];
  const artists: YTSearchArtist[] = [];
  const seenTracks = new Set<string>();
  const seenAlbums = new Set<string>();
  const seenArtists = new Set<string>();

  for (const section of sections) {
    const card = section?.musicCardShelfRenderer;
    if (card) {
      const cardTitle = joinRuns(card?.title?.runs);
      const cardSubtitle = joinRuns(card?.subtitle?.runs);
      const cardThumb = bestThumb(card?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);
      const cardNav = card?.title?.runs?.[0]?.navigationEndpoint ?? card?.onTap;
      const cardBrowseId = cardNav?.browseEndpoint?.browseId ?? '';
      const cardVideoId = cardNav?.watchEndpoint?.videoId ?? '';

      if (cardBrowseId.startsWith('UC') || /\bartist\b/i.test(cardSubtitle)) {
        topArtist = {
          id: cardBrowseId || `artist-${cardTitle}`,
          name: cardTitle,
          subtitle: cardSubtitle || 'Artist',
          artworkUrl: cardThumb,
          externalUrl: cardBrowseId ? `https://music.youtube.com/channel/${cardBrowseId}` : '',
        };
        if (!seenArtists.has(topArtist.id)) {
          seenArtists.add(topArtist.id);
          artists.push(topArtist);
        }
      } else if (cardVideoId) {
        const subParts = cardSubtitle.split('•').map(s => s.trim()).filter(Boolean);
        const artistName =
          subParts.find(
            p => !/^(song|track|video|album|single|ep|\d+:\d+|[\d.]+[kmb]?\s*plays?)$/i.test(p),
          ) ?? '';
        const t: YTSearchTrack = {
          id: cardVideoId,
          videoId: cardVideoId,
          title: cardTitle,
          artistName,
          subtitle: cardSubtitle,
          artworkUrl: cardThumb,
          externalUrl: `https://music.youtube.com/watch?v=${cardVideoId}`,
        };
        topTracks.push(t);
        if (!seenTracks.has(t.videoId)) {
          seenTracks.add(t.videoId);
          tracks.push(t);
        }
      }

      const cardContents: any[] = card?.contents ?? [];
      for (const c of cardContents) {
        const r = c?.musicResponsiveListItemRenderer;
        if (!r) continue;
        const p = parseResponsiveItem(r);
        if (p.videoId && !seenTracks.has(p.videoId)) {
          const t: YTSearchTrack = {
            id: p.videoId,
            videoId: p.videoId,
            title: p.title,
            artistName: p.artistName || topArtist?.name || '',
            subtitle: p.subtitle,
            artworkUrl: p.artworkUrl,
            externalUrl: `https://music.youtube.com/watch?v=${p.videoId}`,
          };
          topTracks.push(t);
          seenTracks.add(p.videoId);
          tracks.push(t);
        }
      }
      continue;
    }

    const shelf = section?.musicShelfRenderer;
    if (!shelf) continue;
    const shelfContents: any[] = shelf?.contents ?? [];
    for (const entry of shelfContents) {
      const r = entry?.musicResponsiveListItemRenderer;
      if (!r) continue;
      const p = parseResponsiveItem(r);
      if (!p.title) continue;

      if (p.pageType === 'MUSIC_PAGE_TYPE_ARTIST' || (p.browseId.startsWith('UC') && !p.videoId)) {
        const id = p.browseId || `artist-${p.title}`;
        if (!seenArtists.has(id)) {
          seenArtists.add(id);
          artists.push({
            id,
            name: p.title,
            subtitle: p.subtitle || 'Artist',
            artworkUrl: p.artworkUrl,
            externalUrl: p.browseId ? `https://music.youtube.com/channel/${p.browseId}` : '',
          });
        }
      } else if (
        p.pageType === 'MUSIC_PAGE_TYPE_ALBUM' ||
        (p.browseId.startsWith('MPREb_') && !p.videoId)
      ) {
        const id = p.browseId || `album-${p.title}`;
        if (!seenAlbums.has(id)) {
          seenAlbums.add(id);
          albums.push({
            id,
            title: p.title,
            artistName: p.artistName,
            artworkUrl: p.artworkUrl,
            kindLabel: /\bsingle\b/i.test(p.subtitle) ? 'Single' : 'Album',
            externalUrl: p.browseId ? `https://music.youtube.com/browse/${p.browseId}` : '',
          });
        }
      } else if (p.videoId && !seenTracks.has(p.videoId)) {
        seenTracks.add(p.videoId);
        tracks.push({
          id: p.videoId,
          videoId: p.videoId,
          title: p.title,
          artistName: p.artistName,
          subtitle: p.subtitle,
          artworkUrl: p.artworkUrl,
          externalUrl: `https://music.youtube.com/watch?v=${p.videoId}`,
        });
      }
    }
  }

  return {
    topArtist: topArtist ?? artists[0] ?? null,
    topTracks: topTracks.length > 0 ? topTracks.slice(0, 4) : tracks.slice(0, 4),
    tracks,
    albums,
    artists,
  };
}

export async function searchYouTubeMusicAll(query: string, signal?: AbortSignal): Promise<YTSearchAll> {
  const requests = await Promise.allSettled([
    searchYouTubeMusicSummary(query, signal, 'song'),
    searchYouTubeMusicSummary(query, signal, 'video'),
    searchYouTubeMusicSummary(query, signal, 'album'),
    searchYouTubeMusicSummary(query, signal, 'artist'),
  ]);
  const summaries = requests.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (summaries.length === 0) {
    const failure = requests.find(result => result.status === 'rejected');
    throw failure?.status === 'rejected' ? failure.reason : new Error('YouTube Music search failed');
  }
  const uniqueById = <T extends { id: string }>(items: T[]) => {
    const seen = new Set<string>();
    return items.filter(item => {
      if (!item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };
  const songSummary = requests[0].status === 'fulfilled' ? requests[0].value : null;
  const videoSummary = requests[1].status === 'fulfilled' ? requests[1].value : null;
  const albumSummary = requests[2].status === 'fulfilled' ? requests[2].value : null;
  const artistSummary = requests[3].status === 'fulfilled' ? requests[3].value : null;
  return {
    tracks: uniqueById(songSummary?.tracks ?? []),
    videos: uniqueById(videoSummary?.tracks ?? []),
    albums: uniqueById(albumSummary?.albums ?? []),
    artists: uniqueById(artistSummary?.artists ?? []),
    topArtist: summaries.find(summary => summary.topArtist)?.topArtist ?? null,
  };
}

export async function getYouTubeMusicSearchSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<YTSearchSuggestions> {
  const empty: YTSearchSuggestions = {
    queries: [],
    recommendedTracks: [],
    recommendedAlbums: [],
    recommendedArtists: [],
  };
  const trimmed = query.trim();
  if (!trimmed) return empty;

  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/music/get_search_suggestions?prettyPrint=false', {
      method: 'POST',
      signal,
      headers: WEB_REMIX_HEADERS,
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20250101.01.00',
            hl: 'en',
            gl: 'IN',
          },
        },
        input: trimmed,
      }),
    });
    if (!res.ok) return empty;
    const json = await res.json();
    const contents: any[] = json?.contents ?? [];
    const queryRows: any[] = contents[0]?.searchSuggestionsSectionRenderer?.contents ?? [];
    const queries = queryRows.flatMap(entry => {
      const runs = entry?.searchSuggestionRenderer?.suggestion?.runs;
      return Array.isArray(runs)
        ? [runs.map((run: { text?: string }) => run?.text ?? '').join('').trim()].filter(Boolean)
        : [];
    }).slice(0, 5);

    const itemRows: any[] = contents[1]?.searchSuggestionsSectionRenderer?.contents ?? [];
    const recommendedTracks: YTSearchTrack[] = [];
    const recommendedAlbums: FeedAlbum[] = [];
    const recommendedArtists: YTSearchArtist[] = [];
    const seen = new Set<string>();
    for (const entry of itemRows) {
      const renderer = entry?.musicResponsiveListItemRenderer;
      if (!renderer) continue;
      const item = parseResponsiveItem(renderer);
      if (!item.title) continue;
      if (item.pageType === 'MUSIC_PAGE_TYPE_ARTIST' || (item.browseId.startsWith('UC') && !item.videoId)) {
        const id = item.browseId || `artist-${item.title}`;
        if (seen.has(id)) continue;
        seen.add(id);
        recommendedArtists.push({
          id,
          name: item.title,
          subtitle: item.subtitle || 'Artist',
          artworkUrl: item.artworkUrl,
          externalUrl: item.browseId ? `https://music.youtube.com/channel/${item.browseId}` : '',
        });
      } else if (item.pageType === 'MUSIC_PAGE_TYPE_ALBUM' || (item.browseId.startsWith('MPREb_') && !item.videoId)) {
        const id = item.browseId || `album-${item.title}`;
        if (seen.has(id)) continue;
        seen.add(id);
        recommendedAlbums.push({
          id,
          title: item.title,
          artistName: item.artistName,
          artworkUrl: item.artworkUrl,
          kindLabel: /\bsingle\b/i.test(item.subtitle) ? 'Single' : 'Album',
          externalUrl: item.browseId ? `https://music.youtube.com/browse/${item.browseId}` : '',
        });
      } else if (item.videoId && !seen.has(item.videoId)) {
        seen.add(item.videoId);
        recommendedTracks.push({
          id: item.videoId,
          videoId: item.videoId,
          title: item.title,
          artistName: item.artistName,
          subtitle: item.subtitle,
          artworkUrl: item.artworkUrl,
          externalUrl: `https://music.youtube.com/watch?v=${item.videoId}`,
        });
      }
    }
    return { queries, recommendedTracks, recommendedAlbums, recommendedArtists };
  } catch (error) {
    if (signal?.aborted) throw error;
    return empty;
  }
}
