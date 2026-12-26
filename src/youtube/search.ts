import type { FeedAlbum } from '../dashboard/newbieData';
import { innerTubePost } from './client';

export type YTSearchTrack = {
  isVideo?: boolean;
  artistId?: string;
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

function parseResponsiveItem(item: Record<string, any>, shelfTitle = '') {
  const flex = item?.flexColumns;
  const titleRuns = item?.title?.runs ?? flex?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const subRuns = item?.subtitle?.runs ?? flex?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const title = joinRuns(titleRuns);
  const details = [
    joinRuns(subRuns),
    ...(flex?.slice(2) ?? []).map((column: Record<string, any>) =>
      joinRuns(column.musicResponsiveListItemFlexColumnRenderer?.text?.runs)),
    joinRuns(item?.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs),
  ];
  const subtitle = [...new Set(details.filter(Boolean))].join(' • ');
  const thumbs = item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  const artworkUrl = bestThumb(thumbs);
  const nav = item?.onTap ?? item?.navigationEndpoint ?? titleRuns?.[0]?.navigationEndpoint;
  const overlay = item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;
  const watch = nav?.watchEndpoint ?? overlay?.watchEndpoint;
  const videoType = watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType;
  const artistId = subRuns?.find((run: Record<string, any>) =>
    run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC'),
  )?.navigationEndpoint.browseEndpoint.browseId;
  const videoId = item?.playlistItemData?.videoId ?? watch?.videoId ?? '';
  const browseId = nav?.browseEndpoint?.browseId ?? '';
  const pageType =
    nav?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType ?? '';
  const subParts = subtitle.split('•').map(s => s.trim()).filter(Boolean);
  const artistName =
    subParts.find(
      p => !/^(song|track|video|album|single|ep|artist|\d+:\d+|[\d.]+[kmb]?\s*plays?)$/i.test(p),
    ) ?? subParts[0] ?? '';
  const isVideo = videoType === 'MUSIC_VIDEO_TYPE_ATV' ? false
    : /^MUSIC_VIDEO_TYPE_(OMV|UGC|OFFICIAL_SOURCE_MUSIC)$/i.test(videoType) ||
      /^videos?$/i.test(shelfTitle) || subParts.some(part => /^(music )?video$|\bviews?$/i.test(part));
  return { title, subtitle, artworkUrl, videoId, browseId, pageType, artistName, artistId, isVideo };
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

  const json = await innerTubePost(
    'search',
    {
      query: trimmed,
      ...(filter ? { params: SEARCH_FILTER_PARAMS[filter] } : {}),
    },
    {
      signal,
      cacheKey: `search:${filter ?? 'all'}:${trimmed.toLowerCase()}`,
    },
  );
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

  function addItem(item: Record<string, any>, shelfTitle: string, top: boolean) {
    const p = parseResponsiveItem(item, shelfTitle);
    if (!p.title) return;
    if (p.pageType === 'MUSIC_PAGE_TYPE_ARTIST' || p.browseId.startsWith('UC') ||
        (!p.videoId && /^artist\b/i.test(p.subtitle))) {
      const id = p.browseId || 'artist-' + p.title;
      if (seenArtists.has(id)) return;
      seenArtists.add(id);
      const artist = {
        id,
        name: p.title,
        subtitle: p.subtitle || 'Artist',
        artworkUrl: p.artworkUrl,
        externalUrl: p.browseId ? 'https://music.youtube.com/channel/' + p.browseId : '',
      };
      artists.push(artist);
      if (top && !topArtist) topArtist = artist;
    } else if (p.pageType === 'MUSIC_PAGE_TYPE_ALBUM' || p.browseId.startsWith('MPREb_')) {
      const id = p.browseId || 'album-' + p.title;
      if (seenAlbums.has(id)) return;
      seenAlbums.add(id);
      albums.push({
        id,
        title: p.title,
        artistName: p.artistName,
        artworkUrl: p.artworkUrl,
        kindLabel: /\bsingle\b/i.test(p.subtitle) ? 'Single' : 'Album',
        externalUrl: p.browseId ? 'https://music.youtube.com/browse/' + p.browseId : '',
      });
    } else if (p.videoId && !seenTracks.has(p.videoId)) {
      seenTracks.add(p.videoId);
      const track = {
        id: p.videoId,
        videoId: p.videoId,
        title: p.title,
        artistName: p.artistName || topArtist?.name || '',
        artistId: p.artistId,
        isVideo: filter ? filter === 'video' : p.isVideo,
        subtitle: p.subtitle
          .replace(/^(?:song|track|video)\s*•\s*/i, '')
          .replace(/(\d+:\d{2})\s*•\s*[\d,.]+[kmb]?\s*plays?$/i, '$1'),
        artworkUrl: p.artworkUrl,
        externalUrl: 'https://music.youtube.com/watch?v=' + p.videoId,
      };
      tracks.push(track);
      if (top) topTracks.push(track);
    }
  }

  function visit(entry: Record<string, any>, title = '', top = false) {
    if (entry?.musicResponsiveListItemRenderer) {
      addItem(entry.musicResponsiveListItemRenderer, title, top);
      return;
    }
    const card = entry?.musicCardShelfRenderer;
    const shelf = entry?.musicShelfRenderer;
    if (card) addItem(card, '', true);
    const contents = (card ?? shelf ?? entry?.itemSectionRenderer)?.contents;
    if (!Array.isArray(contents)) return;
    const shelfTitle = joinRuns(shelf?.title?.runs) || title;
    for (const child of contents) visit(child, shelfTitle, top || Boolean(card));
  }

  for (const section of sections) visit(section);

  return {
    topArtist: topArtist ?? artists[0] ?? null,
    topTracks: topTracks.length > 0 ? topTracks.slice(0, 4) : tracks.slice(0, 4),
    tracks,
    albums,
    artists,
  };
}

export async function searchYouTubeMusicAll(query: string, signal?: AbortSignal): Promise<YTSearchAll> {
  const summary = await searchYouTubeMusicSummary(query, signal);
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  const key = normalize(query);
  const exactTitle = (track: YTSearchTrack) => normalize(track.title) === key;
  const artistHit = summary.artists.find(artist => normalize(artist.name) === key);
  const mixedSongs = summary.tracks.filter(track => !track.isVideo);

  async function supplement(term: string, filter?: YTSearchFilter) {
    try {
      return await searchYouTubeMusicSummary(term, signal, filter);
    } catch (error) {
      if (signal?.aborted) throw error;
      return null;
    }
  }

  const exact = mixedSongs.find(exactTitle);
  const needsSongs = mixedSongs.length < 3 || (!artistHit && (!exact || !/\d+:\d{2}/.test(exact.subtitle)));
  const filtered = needsSongs ? await supplement(query, 'song') : null;
  const filteredIds = new Set(filtered?.tracks.map(track => track.videoId));
  const songs = filtered
    ? [...filtered.tracks, ...mixedSongs.filter(track => !filteredIds.has(track.videoId))]
    : mixedSongs;
  const lead = songs.find(exactTitle) ?? songs[0];
  const name = artistHit?.name ?? lead?.artistName.split(/, | & | feat\. /i)[0].trim();
  const artistKey = normalize(name ?? '');
  const matchesLead = (artist: YTSearchArtist) =>
    artist.id === lead?.artistId || normalize(artist.name) === artistKey;
  const byArtist = (track: YTSearchTrack) =>
    Boolean(lead?.artistId && lead.artistId === track.artistId) ||
    track.artistName.split(/, | & | feat\. /i).some(part => normalize(part) === artistKey);
  let topArtist = artistHit ?? summary.artists.find(matchesLead);
  const matchTitle = lead && exactTitle(lead);
  const related = songs.filter(byArtist);
  const needsArtistTracks = matchTitle && related.length < 3;
  if (name && artistKey !== key && (!topArtist || needsArtistTracks)) {
    const profile = await supplement(name, needsArtistTracks ? undefined : 'artist');
    topArtist ??= profile?.artists.find(matchesLead);
    if (needsArtistTracks) {
      const seen = new Set(related.map(track => normalize(track.title)));
      for (const track of profile?.tracks ?? []) {
        if (track.isVideo || !byArtist(track) || seen.has(normalize(track.title))) continue;
        seen.add(normalize(track.title));
        related.push(track);
        if (related.length === 3) break;
      }
    }
  }
  if (!topArtist && name && lead) {
    topArtist = {
      id: lead.artistId || 'artist-' + artistKey,
      name,
      subtitle: 'Artist',
      artworkUrl: lead.artworkUrl,
      externalUrl: lead.artistId ? 'https://music.youtube.com/channel/' + lead.artistId : '',
    };
  }
  const highlights = matchTitle
    ? [lead, ...related.filter(track => !exactTitle(track)).slice(0, 2)]
    : [];
  const highlightedIds = new Set(highlights.map(track => track.videoId));
  const tracks = [...highlights, ...songs.filter(track => !highlightedIds.has(track.videoId))];
  topArtist ??= summary.artists[0];
  const artists = topArtist
    ? [topArtist, ...summary.artists.filter(artist => artist.id !== topArtist.id)]
    : summary.artists;
  const songIds = new Set(tracks.map(track => track.videoId));
  return {
    tracks,
    videos: summary.tracks.filter(track => track.isVideo && !songIds.has(track.videoId)),
    albums: summary.albums,
    artists,
    topArtist: topArtist ?? null,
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
    const json = await innerTubePost(
      'music/get_search_suggestions',
      { input: trimmed },
      {
        signal,
        cacheKey: `suggest:${trimmed.toLowerCase()}`,
        ttlMs: 3 * 60 * 1000,
      },
    );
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
