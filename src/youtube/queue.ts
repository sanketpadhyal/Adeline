import type { InnertubeSong } from '../dashboard/innertube';
import { searchYouTubeMusicSummary } from './search';
import { innerTubePost } from './client';

type TextRun = { text?: string };
type Thumbnail = { url?: string };

type PlaylistPanelItem = {
  playlistPanelVideoRenderer?: {
    videoId?: string;
    title?: { runs?: TextRun[] };
    shortBylineText?: { runs?: TextRun[] };
    thumbnail?: { thumbnails?: Thumbnail[] };
  };
};

type NextResponse = {
  contents?: {
    singleColumnMusicWatchNextResultsRenderer?: {
      tabbedRenderer?: {
        watchNextTabbedResultsRenderer?: {
          tabs?: {
            tabRenderer?: {
              title?: string;
              endpoint?: { browseEndpoint?: { browseId?: string } };
              content?: {
                musicQueueRenderer?: {
                  content?: {
                    playlistPanelRenderer?: {
                      contents?: PlaylistPanelItem[];
                    };
                  };
                };
              };
            };
          }[];
        };
      };
    };
  };
};

function runsText(runs?: TextRun[]): string {
  return runs?.map(r => r.text ?? '').join('').trim() ?? '';
}

function sizeThumb(url?: string, size = 120): string {
  if (!url) return '';
  const clean = url.startsWith('//') ? `https:${url}` : url;
  if (clean.includes('googleusercontent.com') || clean.includes('ggpht.com')) {
    return clean.replace(/=w\d+-h\d+[^&]*/, `=w${size}-h${size}-l90-rj`);
  }
  return clean;
}

export async function fetchUpNextQueue(
  videoId: string,
  signal?: AbortSignal,
): Promise<{ queue: InnertubeSong[]; lyricsBrowseId: string | null }> {
  const data = await innerTubePost<NextResponse>(
    'next',
    {
      videoId,
      playlistId: `RDAMVM${videoId}`,
      isAudioOnly: true,
    },
    {
      signal,
      cacheKey: `next:${videoId}`,
      ttlMs: 10 * 60 * 1000,
    },
  ).catch(() => null);

  if (!data) return { queue: [], lyricsBrowseId: null };
  const tabs =
    data.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
      ?.watchNextTabbedResultsRenderer?.tabs ?? [];

  const queue: InnertubeSong[] = [];
  let lyricsBrowseId: string | null = null;

  for (const tab of tabs) {
    const tr = tab.tabRenderer;
    if (!tr) continue;
    if (tr.title?.toLowerCase() === 'lyrics') {
      lyricsBrowseId = tr.endpoint?.browseEndpoint?.browseId ?? null;
    }
    const items = tr.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents ?? [];
    for (const item of items) {
      const r = item.playlistPanelVideoRenderer;
      if (!r?.videoId) continue;
      const title = runsText(r.title?.runs);
      const artistName = runsText(r.shortBylineText?.runs);
      const thumbs = r.thumbnail?.thumbnails;
      const artworkUrl = sizeThumb(thumbs?.[thumbs.length - 1]?.url, 120);
      if (title) {
        queue.push({
          id: r.videoId,
          videoId: r.videoId,
          name: title,
          artistName: artistName || 'YouTube Music',
          artworkUrl,
        });
      }
    }
  }

  return { queue, lyricsBrowseId };
}

export async function searchYouTubeMusicSongs(
  query: string,
  signal?: AbortSignal,
): Promise<InnertubeSong[]> {
  const { tracks } = await searchYouTubeMusicSummary(query, signal, 'song');
  return tracks.map(track => ({
    id: track.id,
    videoId: track.videoId,
    name: track.title,
    artistName: track.artistName,
    artworkUrl: track.artworkUrl,
  }));
}
