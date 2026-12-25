export type YTBrowseTrack = {
  id: string;
  videoId: string;
  number: number;
  name: string;
  artistName: string;
  duration: string;
  durationMs: number;
  artworkUrl: string;
};

const WEB_REMIX_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
};

function joinRuns(runs: unknown): string {
  if (!Array.isArray(runs)) return '';
  return runs.map((r: { text?: string }) => r?.text ?? '').join('').trim();
}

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

function parseDurationMs(text: string): number {
  const m = text.match(/(\d+):(\d{2})/);
  if (!m) return 0;
  return (Number(m[1]) * 60 + Number(m[2])) * 1000;
}

export async function fetchYouTubeBrowseTracks(
  browseId: string,
  fallbackArtist: string,
  fallbackArtwork: string,
  signal?: AbortSignal,
): Promise<YTBrowseTrack[]> {
  if (!browseId) return [];
  const res = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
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
      browseId,
    }),
  });
  if (!res.ok) return [];
  const json = await res.json();

  const sections: any[] =
    json?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer?.contents ??
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ??
    [];

  const tracks: YTBrowseTrack[] = [];
  const seen = new Set<string>();

  for (const section of sections) {
    const shelf = section?.musicShelfRenderer ?? section?.musicPlaylistShelfRenderer;
    if (!shelf) continue;
    const items: any[] = shelf?.contents ?? [];
    for (const entry of items) {
      const r = entry?.musicResponsiveListItemRenderer;
      if (!r) continue;
      const flex: any[] = r?.flexColumns ?? [];
      const fixed: any[] = r?.fixedColumns ?? [];
      const name = joinRuns(flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const subText = joinRuns(flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
      const durText =
        joinRuns(fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs) ||
        (subText.match(/(\d+:\d{2})/)?.[1] ?? '');
      const videoId =
        r?.playlistItemData?.videoId ??
        flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId ??
        r?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ??
        '';
      if (!name || !videoId || seen.has(videoId)) continue;
      seen.add(videoId);
      const subParts = subText.split('•').map(s => s.trim()).filter(Boolean);
      const artistName =
        subParts.find(p => !/^(song|track|video|\d+:\d+|[\d.]+[kmb]?\s*plays?)$/i.test(p)) ??
        fallbackArtist;
      const artworkUrl =
        bestThumb(r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails) || fallbackArtwork;
      tracks.push({
        id: videoId,
        videoId,
        number: tracks.length + 1,
        name,
        artistName,
        duration: durText,
        durationMs: parseDurationMs(durText),
        artworkUrl,
      });
    }
    if (tracks.length > 0 && browseId.startsWith('UC')) break;
  }

  return tracks;
}
