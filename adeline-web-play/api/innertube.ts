import type { VercelRequest, VercelResponse } from '@vercel/node';

const ALLOWED_ENDPOINTS = new Set([
  'browse',
  'search',
  'next',
  'player',
  'music/get_search_suggestions',
]);

const CLIENT_VERSION = '1.20250310.01.00';

const HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  'X-Origin': 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
  'X-YouTube-Client-Name': '67',
  'X-YouTube-Client-Version': CLIENT_VERSION,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body ?? {});
  const endpoint = String(req.query.endpoint ?? rawBody.endpoint ?? '');
  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return res.status(400).json({ error: 'Invalid endpoint' });
  }

  const bodyPayload = rawBody.body && typeof rawBody.body === 'object' ? rawBody.body : rawBody;
  const gl = typeof rawBody.gl === 'string' && /^[A-Za-z]{2}$/.test(rawBody.gl) ? rawBody.gl.toUpperCase() : 'US';

  const upstreamPayload = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: CLIENT_VERSION,
        hl: 'en',
        gl,
      },
    },
    ...bodyPayload,
  };

  const upstreamUrl = new URL(`https://music.youtube.com/youtubei/v1/${endpoint}`);
  upstreamUrl.searchParams.set('prettyPrint', 'false');
  const continuation = req.query.continuation;
  if (endpoint === 'search' && typeof continuation === 'string' && continuation.length <= 4096) {
    upstreamUrl.searchParams.set('continuation', continuation);
    upstreamUrl.searchParams.set('ctoken', continuation);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(upstreamPayload),
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=120');
    return res.send(text);
  } catch {
    return res.status(502).json({ error: 'Upstream request failed' });
  }
}
