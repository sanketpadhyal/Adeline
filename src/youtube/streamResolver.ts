import { getPoToken, type PoTokenResult } from '../../modules/stream-proxy';

type InnertubeClientConfig = {
  clientName: string;
  clientVersion: string;
  userAgent: string;
  extra?: Record<string, unknown>;
};

const FAST_CLIENTS: InnertubeClientConfig[] = [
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
    extra: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' },
  },
];

const FALLBACK_CLIENTS: InnertubeClientConfig[] = [
  {
    clientName: 'ANDROID_VR',
    clientVersion: '1.60.19',
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    extra: { androidSdkVersion: 32, deviceMake: 'Oculus', deviceModel: 'Quest 3' },
  },
  {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20250310.01.00',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133.0.0.0 Safari/537.36',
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
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 64;
const streamCache = new Map<string, ResolvedStream>();
const inFlight = new Map<string, Promise<ResolvedStream | null>>();
let cachedPoBundle: PoTokenResult | null = null;
let poWarmStarted = false;

function warmPoToken() {
  if (poWarmStarted) return;
  poWarmStarted = true;
  void getPoToken('dQw4w9WgXcQ').then(bundle => {
    if (bundle?.poToken) cachedPoBundle = bundle;
  });
}

function cacheStream(videoId: string, resolved: ResolvedStream) {
  if (streamCache.has(videoId)) {
    streamCache.delete(videoId);
  } else if (streamCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
  streamCache.set(videoId, resolved);
}

function pickBestAudioFormat(formats: AdaptiveFormat[]): AdaptiveFormat | null {
  const audioOnly = formats.filter(
    f => typeof f.url === 'string' && f.mimeType?.startsWith('audio/'),
  );
  if (audioOnly.length === 0) return null;

  const preferredOrder = [251, 140, 250, 249, 139];
  for (const itag of preferredOrder) {
    const match = audioOnly.find(f => f.itag === itag);
    if (match) return match;
  }

  return audioOnly.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
}

async function fetchClientStream(
  videoId: string,
  client: InnertubeClientConfig,
  poBundle: PoTokenResult | null,
  signal?: AbortSignal,
): Promise<ResolvedStream | null> {
  const clientBody: Record<string, unknown> = {
    clientName: client.clientName,
    clientVersion: client.clientVersion,
    hl: 'en',
    gl: 'US',
    ...client.extra,
  };
  if (poBundle?.visitorData) {
    clientBody.visitorData = poBundle.visitorData;
  }

  const requestBody: Record<string, unknown> = {
    videoId,
    contentCheckOk: true,
    racyCheckOk: true,
    context: { client: clientBody },
  };
  if (poBundle?.poToken) {
    requestBody.serviceIntegrityDimensions = { poToken: poBundle.poToken };
  }

  const res = await fetch('https://music.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': client.userAgent,
      Origin: 'https://music.youtube.com',
      ...(poBundle?.visitorData ? { 'X-Goog-Visitor-Id': poBundle.visitorData } : {}),
    },
    body: JSON.stringify(requestBody),
  });

  if (!res.ok) return null;
  const data: PlayerResponse = await res.json();
  if (data.playabilityStatus?.status !== 'OK') return null;

  const format = pickBestAudioFormat(data.streamingData?.adaptiveFormats ?? []);
  if (!format?.url) return null;

  const streamUrl =
    poBundle?.poToken && !format.url.includes('pot=')
      ? `${format.url}&pot=${encodeURIComponent(poBundle.poToken)}`
      : format.url;

  const ttlSec = Number(data.streamingData?.expiresInSeconds ?? 18000);
  return {
    videoId,
    url: streamUrl,
    mimeType: format.mimeType ?? 'audio/mp4',
    bitrate: format.bitrate ?? 128000,
    contentLength: Number(format.contentLength ?? 0),
    itag: format.itag ?? 0,
    durationSec: Number(data.videoDetails?.lengthSeconds ?? 0),
    clientName: client.clientName,
    userAgent: client.userAgent,
    expiresAt: Date.now() + ttlSec * 1000,
  };
}

function raceClients(
  videoId: string,
  clients: InnertubeClientConfig[],
  poBundle: PoTokenResult | null,
  signal?: AbortSignal,
): Promise<ResolvedStream | null> {
  const raceController = new AbortController();
  const onAbort = () => raceController.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  return new Promise(resolve => {
    let remaining = clients.length;
    let settled = false;

    for (const client of clients) {
      fetchClientStream(videoId, client, poBundle, raceController.signal)
        .then(result => {
          if (settled) return;
          if (result) {
            settled = true;
            raceController.abort();
            signal?.removeEventListener('abort', onAbort);
            resolve(result);
            return;
          }
          remaining -= 1;
          if (remaining === 0) {
            signal?.removeEventListener('abort', onAbort);
            resolve(null);
          }
        })
        .catch(() => {
          if (settled) return;
          remaining -= 1;
          if (remaining === 0) {
            signal?.removeEventListener('abort', onAbort);
            resolve(null);
          }
        });
    }
  });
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
  warmPoToken();
  const cached = getCachedStream(videoId);
  if (cached) return cached;

  const existing = inFlight.get(videoId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const poBundle = cachedPoBundle;
      const fast = await raceClients(videoId, FAST_CLIENTS, poBundle, signal);
      if (fast) {
        cacheStream(videoId, fast);
        return fast;
      }
      if (signal?.aborted) return null;

      for (const client of FALLBACK_CLIENTS) {
        if (signal?.aborted) return null;
        try {
          const fallback = await fetchClientStream(videoId, client, poBundle, signal);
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
