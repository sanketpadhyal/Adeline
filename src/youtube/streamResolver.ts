import { notifyYouTubeRateLimit } from './notifications';

type InnertubeClientConfig = {
  id: string;
  clientName: string;
  clientVersion: string;
  userAgent: string;
  directOk?: boolean;
  extra?: Record<string, unknown>;
};

const CLIENT_CATALOG: InnertubeClientConfig[] = [
  {
    id: 'IOS_PRODUCER',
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
  },
  {
    id: 'VISIONOS_0_1',
    clientName: 'IOS',
    clientVersion: '20.10.4',
    userAgent: 'com.google.ios.youtube/20.10.4 (RealityDevice14,1; U; CPU OS 1_0 like Mac OS X; en_US)',
    extra: {
      deviceMake: 'Apple',
      deviceModel: 'RealityDevice14,1',
      osName: 'visionOS',
      osVersion: '1.0.21N307',
    },
  },
  {
    id: 'ANDROID',
    clientName: 'ANDROID',
    clientVersion: '20.10.38',
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    extra: { androidSdkVersion: 34 },
  },
  {
    id: 'IOS',
    clientName: 'IOS',
    clientVersion: '20.03.02',
    userAgent: 'com.google.ios.youtube/20.03.02 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)',
    extra: {
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      osName: 'iPhone',
      osVersion: '18.2.1.22C161',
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
  clientId: string;
  clientName: string;
  userAgent: string;
  directOk: boolean;
  expiresAt: number;
};

type ClientHealth = {
  successes: number;
  consecutiveFailures: number;
  cooldownUntilMs: number;
};

type InFlightStream = {
  controller: AbortController;
  promise: Promise<ResolvedStream | null>;
  subscribers: number;
};

const MAX_CACHE_ENTRIES = 64;
const FAILED_CLIENT_TTL_MS = 120_000;
const streamCache = new Map<string, ResolvedStream>();
const inFlight = new Map<string, InFlightStream>();
const failedByVideo = new Map<string, Map<string, number>>();
const clientHealth = new Map<string, ClientHealth>();
let rateLimitUntilMs = 0;

function subscribeToStream(videoId: string, entry: InFlightStream, signal?: AbortSignal): Promise<ResolvedStream | null> {
  if (signal?.aborted) return Promise.reject(new Error('Request aborted'));
  entry.subscribers += 1;
  return new Promise((resolve, reject) => {
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      signal?.removeEventListener('abort', onAbort);
      entry.subscribers -= 1;
      if (entry.subscribers === 0 && inFlight.get(videoId) === entry) {
        inFlight.delete(videoId);
        entry.controller.abort();
      }
    };
    const onAbort = () => {
      release();
      reject(new Error('Request aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    entry.promise.then(
      value => {
        release();
        resolve(value);
      },
      error => {
        release();
        reject(error);
      },
    );
  });
}

function recordClientSuccess(clientId: string) {
  const prev = clientHealth.get(clientId);
  clientHealth.set(clientId, {
    successes: Math.min((prev?.successes ?? 0) + 1, 20),
    consecutiveFailures: 0,
    cooldownUntilMs: 0,
  });
}

function recordClientFailure(clientId: string, videoId?: string) {
  const prev = clientHealth.get(clientId);
  const consecutive = (prev?.consecutiveFailures ?? 0) + 1;
  clientHealth.set(clientId, {
    successes: prev?.successes ?? 0,
    consecutiveFailures: consecutive,
    cooldownUntilMs: consecutive >= 2 ? Date.now() + FAILED_CLIENT_TTL_MS : 0,
  });
  if (videoId) {
    let map = failedByVideo.get(videoId);
    if (!map) {
      map = new Map();
      failedByVideo.set(videoId, map);
    }
    map.set(clientId, Date.now() + FAILED_CLIENT_TTL_MS);
  }
}

function orderedClientsFor(videoId: string): InnertubeClientConfig[] {
  const now = Date.now();
  const excluded = failedByVideo.get(videoId);
  return CLIENT_CATALOG.filter(c => {
    const exp = excluded?.get(c.id);
    if (!exp) return true;
    if (exp <= now) {
      excluded?.delete(c.id);
      return true;
    }
    return false;
  }).sort((a, b) => {
    const ha = clientHealth.get(a.id);
    const hb = clientHealth.get(b.id);
    const sa = (ha && ha.cooldownUntilMs > now ? -100 : 0) + (ha?.successes ?? 0) - (ha?.consecutiveFailures ?? 0) * 8;
    const sb = (hb && hb.cooldownUntilMs > now ? -100 : 0) + (hb?.successes ?? 0) - (hb?.consecutiveFailures ?? 0) * 8;
    if (a.id === 'IOS_PRODUCER' && (!ha || ha.cooldownUntilMs <= now) && ha?.consecutiveFailures === 0) return -1;
    if (b.id === 'IOS_PRODUCER' && (!hb || hb.cooldownUntilMs <= now) && hb?.consecutiveFailures === 0) return 1;
    return sb - sa;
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
  const requestController = new AbortController();
  const timeout = setTimeout(() => requestController.abort(), 8000);
  const onAbort = () => requestController.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      signal: requestController.signal,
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

    if (res.status === 429) {
      const retryAfter = res.headers.get('Retry-After');
      const now = Date.now();
      const deadline = retryAfter && /^\d+$/.test(retryAfter)
        ? now + Number(retryAfter) * 1000
        : Date.parse(retryAfter ?? '');
      rateLimitUntilMs = Math.max(rateLimitUntilMs, now + 60_000, Number.isFinite(deadline) ? deadline : 0);
      notifyYouTubeRateLimit('audio playback');
      throw new Error(`YouTube Music HTTP ${res.status}`);
    }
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
      clientId: client.id,
      clientName: client.clientName,
      userAgent: client.userAgent,
      directOk: Boolean(client.directOk),
      expiresAt: Date.now() + ttlSec * 1000,
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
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
  if (signal?.aborted) throw new Error('Request aborted');
  const cached = getCachedStream(videoId);
  if (cached) return cached;
  const existing = inFlight.get(videoId);
  if (existing) return subscribeToStream(videoId, existing, signal);
  if (Date.now() < rateLimitUntilMs) return null;

  const entry: InFlightStream = { controller: new AbortController(), promise: Promise.resolve(null), subscribers: 0 };
  entry.promise = (async () => {
    try {
      const candidates = orderedClientsFor(videoId);
      const list = candidates.length > 0 ? candidates : CLIENT_CATALOG;
      for (const client of list) {
        if (entry.controller.signal.aborted) return null;
        if (Date.now() < rateLimitUntilMs) return null;
        try {
          const resolved = await fetchClientStream(videoId, client, entry.controller.signal);
          if (resolved) {
            recordClientSuccess(client.id);
            cacheStream(videoId, resolved);
            return resolved;
          }
          recordClientFailure(client.id, videoId);
        } catch {
          if (entry.controller.signal.aborted) return null;
          if (Date.now() < rateLimitUntilMs) return null;
          recordClientFailure(client.id, videoId);
        }
      }
      return null;
    } finally {
      if (inFlight.get(videoId) === entry) inFlight.delete(videoId);
    }
  })();

  inFlight.set(videoId, entry);
  return subscribeToStream(videoId, entry, signal);
}

export function reportPlaybackFailure(videoId: string, clientId?: string) {
  streamCache.delete(videoId);
  if (clientId) {
    recordClientFailure(clientId, videoId);
  }
}

export function prefetchAudioStream(videoId: string) {
  if (getCachedStream(videoId) || Date.now() < rateLimitUntilMs) return;
  const controller = new AbortController();
  void resolveAudioStream(videoId, controller.signal).catch(() => undefined);
  return () => {
    setTimeout(() => controller.abort(), 0);
  };
}

export function invalidateStream(videoId: string) {
  streamCache.delete(videoId);
}

export function clearStreamCache() {
  streamCache.clear();
  for (const entry of inFlight.values()) entry.controller.abort();
  inFlight.clear();
  failedByVideo.clear();
}
