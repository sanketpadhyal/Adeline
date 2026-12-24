import type { InnertubeSong } from '../dashboard/innertube';

const CLIENT_VERSION = '1.20250310.01.00';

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

type SearchResponse = {
  contents?: {
    tabbedSearchResultsRenderer?: {
      tabs?: {
        tabRenderer?: {
          content?: {
            sectionListRenderer?: {
              contents?: {
                musicShelfRenderer?: {
                  contents?: {
                    musicResponsiveListItemRenderer?: {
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
                    };
                  }[];
                };
              }[];
            };
          };
        };
      }[];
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
  const res = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      videoId,
      playlistId: `RDAMVM${videoId}`,
      isAudioOnly: true,
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: CLIENT_VERSION,
          hl: 'en',
          gl: 'US',
        },
      },
    }),
  });

  if (!res.ok) return { queue: [], lyricsBrowseId: null };
  const data: NextResponse = await res.json();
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
      if (title && artworkUrl) {
        queue.push({
          id: `q-${r.videoId}`,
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
  const res = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      query,
      params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: CLIENT_VERSION,
          hl: 'en',
          gl: 'US',
        },
      },
    }),
  });

  if (!res.ok) return [];
  const data: SearchResponse = await res.json();
  const sections =
    data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents ?? [];

  const songs: InnertubeSong[] = [];
  for (const sec of sections) {
    const items = sec.musicShelfRenderer?.contents ?? [];
    for (let i = 0; i < items.length; i += 1) {
      const r = items[i].musicResponsiveListItemRenderer;
      if (!r) continue;
      const videoId = r.playlistItemData?.videoId;
      const cols = r.flexColumns ?? [];
      const name = runsText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const artistName = runsText(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const thumbs = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
      const artworkUrl = sizeThumb(thumbs?.[thumbs.length - 1]?.url, 120);
      if (videoId && name && artworkUrl) {
        songs.push({
          id: `sr-${videoId}-${i}`,
          videoId,
          name,
          artistName: artistName || 'YouTube Music',
          artworkUrl,
        });
      }
    }
  }
  return songs;
}
