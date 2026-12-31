import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Readable } from 'node:stream';

type ClientConfig = {
  id: string;
  clientName: string;
  clientVersion: string;
  userAgent: string;
  extra?: Record<string, unknown>;
};

const CLIENTS: ClientConfig[] = [
  {
    id: 'IOS_PRODUCER',
    clientName: 'IOS_PRODUCER',
    clientVersion: '0.147.945',
    userAgent: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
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
};

type ResolvedInfo = {
  url: string;
  mimeType: string;
  bitrate: number;
  durationSec: number;
  userAgent: string;
  expiresAt: number;
};

const streamCache = new Map<string, ResolvedInfo>();

function pickBestAudio(adaptive: AdaptiveFormat[], muxed: AdaptiveFormat[]): AdaptiveFormat | null {
  const audioOnly = adaptive.filter((f) => typeof f.url === 'string' && f.mimeType?.startsWith('audio/'));
  if (audioOnly.length > 0) {
    const preferred = [140, 251, 250, 249, 139];
    for (const itag of preferred) {
      const match = audioOnly.find((f) => f.itag === itag);
      if (match) return match;
    }
    return audioOnly.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  }
  const playable = muxed.filter((f) => typeof f.url === 'string');
  return playable.find((f) => f.itag === 18) ?? playable[0] ?? null;
}

async function resolveStream(videoId: string): Promise<ResolvedInfo | null> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached;
  }

  const attempts: Array<{ client: string; result: string; reason?: string }> = [];
  for (const client of CLIENTS) {
    try {
      const res = await fetch('https://music.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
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
      if (!res.ok) {
        attempts.push({ client: client.id, result: `http_${res.status}` });
        continue;
      }
      const data = await res.json();
      const playability = data?.playabilityStatus?.status ?? 'UNKNOWN';
      if (playability !== 'OK') {
        const reason = typeof data?.playabilityStatus?.reason === 'string'
          ? data.playabilityStatus.reason
          : undefined;
        attempts.push({ client: client.id, result: `playability_${playability}`, reason });
        continue;
      }
      const format = pickBestAudio(
        data?.streamingData?.adaptiveFormats ?? [],
        data?.streamingData?.formats ?? [],
      );
      if (!format?.url) {
        attempts.push({ client: client.id, result: 'no_playable_format' });
        continue;
      }

      const ttlSec = Number(data?.streamingData?.expiresInSeconds ?? 18000);
      const info: ResolvedInfo = {
        url: format.url,
        mimeType: format.mimeType?.split(';')[0] ?? 'audio/mp4',
        bitrate: format.bitrate ?? 128000,
        durationSec: Number(data?.videoDetails?.lengthSeconds ?? 0),
        userAgent: client.userAgent,
        expiresAt: Date.now() + ttlSec * 1000,
      };
      if (streamCache.size >= 100) {
        const first = streamCache.keys().next().value;
        if (first) streamCache.delete(first);
      }
      streamCache.set(videoId, info);
      return info;
    } catch (error) {
      attempts.push({ client: client.id, result: error instanceof Error ? error.name : 'unknown_error' });
      continue;
    }
  }
  console.warn('Audio stream resolution failed', { attempts });
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const videoId = String(req.query.videoId ?? '').trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    return res.status(400).json({ error: 'Invalid videoId' });
  }

  const info = await resolveStream(videoId);
  if (!info) {
    return res.status(404).json({ error: 'Stream unavailable' });
  }

  if (req.query.resolve === '1') {
    return res.status(200).json({
      videoId,
      mimeType: info.mimeType,
      bitrate: info.bitrate,
      durationSec: info.durationSec,
    });
  }

  const MAX_CHUNK_BYTES = 1_572_864;
  const rawRange = typeof req.headers.range === 'string' ? req.headers.range : undefined;
  let effectiveRange = rawRange;
  if (req.method !== 'HEAD') {
    if (!rawRange) {
      effectiveRange = `bytes=0-${MAX_CHUNK_BYTES - 1}`;
    } else {
      const m = rawRange.match(/^bytes=(\d+)-(\d*)$/);
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Number(m[2]) : start + MAX_CHUNK_BYTES - 1;
        const cappedEnd = Math.min(end, start + MAX_CHUNK_BYTES - 1);
        effectiveRange = `bytes=${start}-${cappedEnd}`;
      }
    }
  }
  const upstreamHeaders: Record<string, string> = {
    'User-Agent': info.userAgent,
  };
  if (effectiveRange) {
    upstreamHeaders.Range = effectiveRange;
  }

  try {
    const upstream = await fetch(info.url, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
    });

    if (!upstream.ok && upstream.status !== 206) {
      streamCache.delete(videoId);
      return res.status(upstream.status).end();
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? info.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    res.setHeader('Cache-Control', 'private, max-age=3600');

    if (req.method === 'HEAD' || !upstream.body) {
      return res.end();
    }

    const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
    nodeStream.pipe(res);
  } catch {
    return res.status(502).end();
  }
}
