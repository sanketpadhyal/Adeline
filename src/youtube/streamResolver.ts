type InnertubeClientConfig = {
  clientName: string;
  clientVersion: string;
  userAgent: string;
  directOk?: boolean;
  extra?: Record<string, unknown>;
};

const PRIMARY_CLIENT: InnertubeClientConfig = {
  clientName: 'IOS_PRODUCER',
  clientVersion: '0.147.945',
  userAgent: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
  directOk: true,
  extra: {
    deviceMake: 'Apple',
    deviceModel: 'iPhone16,2',
    osName: 'iPhone',
    osVersion: '18.3.2.22D82',
  },
};

const FALLBACK_CLIENTS: InnertubeClientConfig[] = [
  {
    clientName: 'ANDROID',
    clientVersion: '20.10.38',
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    extra: { androidSdkVersion: 34 },
  },
  {
    clientName: 'IOS',
    clientVersion: '20.10.4',
    userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    extra: {
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      osName: 'iPhone',
      osVersion: '18.3.2.22D82',
    },
  },
];

type AdaptiveFormat = {
  itag?: number;
  url?: string;
  mimeType?: string;
  bitrate?: number;
  contentLength?: string;
  approxDurationMs?: string;
};

type PlayerResponse = {
  playabilityStatus?: { status?: string; reason?: string };
  streamingData?: {
    expiresInSeconds?: string;
    adaptiveFormats?: AdaptiveFormat[];
    formats?: AdaptiveFormat[];
  };
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    lengthSeconds?: string;
  };
};

export type ResolvedStream = {
  videoId: string;
  url: string;
  mimeType: string;
  bitrate: number;
  contentLength: number;
  itag: number;
  durationSec: number;
  clientName: string;
  userAgent: string;
  directOk: boolean;
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 64;
const streamCache = new Map<string, ResolvedStream>();
const inFlight = new Map<string, Promise<ResolvedStream | null>>();

function cacheStream(videoId: string, resolved: ResolvedStream) {
  if (streamCache.has(videoId)) {
    streamCache.delete(videoId);
  } else if (streamCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
  streamCache.set(videoId, resolved);
}

function pickBestAudioFormat(
  adaptive: AdaptiveFormat[],
  muxed: AdaptiveFormat[],
): AdaptiveFormat | null {
  const audioOnly = adaptive.filter(
    f => typeof f.url === 'string' && f.mimeType?.startsWith('audio/'),
  );
  if (audioOnly.length > 0) {
    const preferredOrder = [251, 140, 250, 249, 139];
    for (const itag of preferredOrder) {
      const match = audioOnly.find(f => f.itag === itag);
      if (match) return match;
    }
    return audioOnly.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  }

  const playableMuxed = muxed.filter(f => typeof f.url === 'string');
  if (playableMuxed.length > 0) {
    return playableMuxed.find(f => f.itag === 18) ?? playableMuxed[0];
  }
  return null;
}

async function fetchClientStream(
  videoId: string,
  client: InnertubeClientConfig,
  signal?: AbortSignal,
): Promise<ResolvedStream | null> {
  const res = await fetch('https://music.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': client.userAgent,
      Origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      context: {
        client: {
          clientName: client.clientName,
          clientVersion: client.clientVersion,
          hl: 'en',
          gl: 'US',
          ...client.extra,
        },
      },
    }),
  });

  if (!res.ok) return null;
  const data: PlayerResponse = await res.json();
  if (data.playabilityStatus?.status !== 'OK') return null;

  const format = pickBestAudioFormat(
    data.streamingData?.adaptiveFormats ?? [],
    data.streamingData?.formats ?? [],
  );
  if (!format?.url) return null;

  const ttlSec = Number(data.streamingData?.expiresInSeconds ?? 18000);
  return {
    videoId,
    url: format.url,
    mimeType: format.mimeType ?? 'audio/mp4',
    bitrate: format.bitrate ?? 128000,
    contentLength: Number(format.contentLength ?? 0),
    itag: format.itag ?? 0,
    durationSec: Number(data.videoDetails?.lengthSeconds ?? 0),
    clientName: client.clientName,
    userAgent: client.userAgent,
    directOk: Boolean(client.directOk),
    expiresAt: Date.now() + ttlSec * 1000,
  };
}

export function getCachedStream(videoId: string): ResolvedStream | null {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached;
  }
  return null;
}

export async function resolveAudioStream(
  videoId: string,
  signal?: AbortSignal,
): Promise<ResolvedStream | null> {
  const cached = getCachedStream(videoId);
  if (cached) return cached;

  const existing = inFlight.get(videoId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const primary = await fetchClientStream(videoId, PRIMARY_CLIENT, signal).catch(() => null);
      if (primary) {
        cacheStream(videoId, primary);
        return primary;
      }
      if (signal?.aborted) return null;

      for (const client of FALLBACK_CLIENTS) {
        if (signal?.aborted) return null;
        try {
          const fallback = await fetchClientStream(videoId, client, signal);
          if (fallback) {
            cacheStream(videoId, fallback);
            return fallback;
          }
        } catch {
          continue;
        }
      }
      return null;
    } finally {
      inFlight.delete(videoId);
    }
  })();

  inFlight.set(videoId, promise);
  return promise;
}

export function prefetchAudioStreams(videoIds: string[]) {
  const targets = videoIds
    .filter(id => id && !getCachedStream(id) && !inFlight.has(id))
    .slice(0, 3);
  for (const id of targets) {
    void resolveAudioStream(id).catch(() => undefined);
  }
}

export function invalidateStream(videoId: string) {
  streamCache.delete(videoId);
}

export function clearStreamCache() {
  streamCache.clear();
  inFlight.clear();
}
