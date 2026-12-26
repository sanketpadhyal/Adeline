import { notifyYouTubeRateLimit } from './notifications';

export const INNER_TUBE_CLIENT_VERSION = '1.20250310.01.00';

export const INNER_TUBE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  'X-Origin': 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
  'X-YouTube-Client-Name': '67',
  'X-YouTube-Client-Version': INNER_TUBE_CLIENT_VERSION,
};

type CacheEntry = {
  data: unknown;
  expiresAt: number;
};

type InFlightEntry = {
  controller: AbortController;
  promise: Promise<unknown>;
  subscribers: number;
};

const MAX_CACHE_ENTRIES = 80;
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const RATE_LIMIT_COOLDOWN_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;

const responseCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightEntry>();
let cooldownUntil = 0;
const forbiddenUntil = new Map<string, number>();

function subscribeToRequest<T>(key: string, entry: InFlightEntry, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) return Promise.reject(new Error('Request aborted'));
  entry.subscribers += 1;
  return new Promise((resolve, reject) => {
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      signal?.removeEventListener('abort', onAbort);
      entry.subscribers -= 1;
      if (entry.subscribers === 0 && inFlight.get(key) === entry) {
        inFlight.delete(key);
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
        resolve(value as T);
      },
      error => {
        release();
        reject(error);
      },
    );
  });
}

function rememberCache(key: string, data: unknown, ttlMs: number) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function isInnerTubeCoolingDown(): boolean {
  return Date.now() < cooldownUntil;
}

export async function innerTubePost<T = Record<string, any>>(
  endpoint: string,
  body: Record<string, unknown>,
  options: {
    signal?: AbortSignal;
    cacheKey?: string;
    ttlMs?: number;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const { signal, cacheKey, ttlMs = DEFAULT_TTL_MS, timeoutMs = REQUEST_TIMEOUT_MS } = options;
  if (signal?.aborted) throw new Error('Request aborted');

  if (cacheKey) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    if (cached) responseCache.delete(cacheKey);
  }

  if (Date.now() < cooldownUntil) {
    throw new Error('YouTube Music temporarily rate-limited');
  }

  if ((forbiddenUntil.get(endpoint) ?? 0) > Date.now()) {
    throw new Error('YouTube Music HTTP 403');
  }

  const dedupeKey = cacheKey ?? `${endpoint}:${JSON.stringify(body)}`;
  const existing = inFlight.get(dedupeKey);
  if (existing) {
    return subscribeToRequest<T>(dedupeKey, existing, signal);
  }

  const requestController = new AbortController();
  const timeout = setTimeout(() => requestController.abort(), timeoutMs);

  const payload = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: INNER_TUBE_CLIENT_VERSION,
        hl: 'en',
        gl: 'IN',
        utcOffsetMinutes: 330,
      },
    },
    ...body,
  };

  const entry: InFlightEntry = { controller: requestController, promise: Promise.resolve(), subscribers: 0 };
  entry.promise = fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    signal: requestController.signal,
    headers: INNER_TUBE_HEADERS,
    body: JSON.stringify(payload),
  })
    .then(async res => {
      if (res.status === 403 || res.status === 429) {
        const retryAfterSeconds = Number(res.headers.get('Retry-After'));
        const retryAfterDate = Date.parse(res.headers.get('Retry-After') ?? '');
        const retryAfterMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : Number.isFinite(retryAfterDate) && retryAfterDate > Date.now()
            ? retryAfterDate - Date.now()
            : RATE_LIMIT_COOLDOWN_MS;
        const until = Date.now() + Math.max(RATE_LIMIT_COOLDOWN_MS, retryAfterMs);
        if (res.status === 403) {
          forbiddenUntil.set(endpoint, until);
          throw new Error('YouTube Music HTTP 403');
        }
        cooldownUntil = Math.max(cooldownUntil, until);
        notifyYouTubeRateLimit(endpoint);
        throw new Error(`YouTube Music HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`YouTube Music HTTP ${res.status}`);
      }
      const json = (await res.json()) as T;
      if (cacheKey) rememberCache(cacheKey, json, ttlMs);
      return json;
    })
    .finally(() => {
      clearTimeout(timeout);
      if (inFlight.get(dedupeKey) === entry) inFlight.delete(dedupeKey);
    });

  inFlight.set(dedupeKey, entry);
  return subscribeToRequest<T>(dedupeKey, entry, signal);
}
