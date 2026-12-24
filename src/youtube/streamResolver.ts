type InnertubeClientConfig = {
  clientName: string;
  clientVersion: string;
  userAgent: string;
  extra?: Record<string, unknown>;
};

const PLAYER_CLIENTS: InnertubeClientConfig[] = [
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
  itag: number;
  durationSec: number;
  clientName: string;
  userAgent: string;
  expiresAt: number;
};

const streamCache = new Map<string, ResolvedStream>();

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

export async function resolveAudioStream(
  videoId: string,
  signal?: AbortSignal,
): Promise<ResolvedStream | null> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached;
  }

  for (const client of PLAYER_CLIENTS) {
    try {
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

      if (!res.ok) continue;
      const data: PlayerResponse = await res.json();
      if (data.playabilityStatus?.status !== 'OK') continue;

      const format = pickBestAudioFormat(data.streamingData?.adaptiveFormats ?? []);
      if (!format?.url) continue;

      const ttlSec = Number(data.streamingData?.expiresInSeconds ?? 18000);
      const resolved: ResolvedStream = {
        videoId,
        url: format.url,
        mimeType: format.mimeType ?? 'audio/mp4',
        bitrate: format.bitrate ?? 128000,
        itag: format.itag ?? 0,
        durationSec: Number(data.videoDetails?.lengthSeconds ?? 0),
        clientName: client.clientName,
        userAgent: client.userAgent,
        expiresAt: Date.now() + ttlSec * 1000,
      };
      streamCache.set(videoId, resolved);
      return resolved;
    } catch {
      continue;
    }
  }

  return null;
}

export function clearStreamCache() {
  streamCache.clear();
}
