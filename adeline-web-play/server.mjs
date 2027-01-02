import { createReadStream, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
const allowedEndpoints = new Set(['browse', 'search', 'next', 'player', 'music/get_search_suggestions']);
const clientVersion = '1.20250310.01.00';
const upstreamHeaders = {
  'Content-Type': 'application/json',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  'X-Origin': 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
  'X-YouTube-Client-Name': '67',
  'X-YouTube-Client-Version': clientVersion,
};
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
]);

async function handleInnertube(request, response, url) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }

  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST, OPTIONS' }).end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const chunks = [];
  let bodySize = 0;
  for await (const chunk of request) {
    bodySize += chunk.length;
    if (bodySize > 1_048_576) {
      response.writeHead(413).end(JSON.stringify({ error: 'Request body too large' }));
      return;
    }
    chunks.push(chunk);
  }

  let parsedBody;
  try {
    parsedBody = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
  } catch {
    response.writeHead(400).end(JSON.stringify({ error: 'Invalid JSON body' }));
    return;
  }

  const rawBody = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};
  const endpoint = String(url.searchParams.get('endpoint') ?? rawBody.endpoint ?? '');
  if (!allowedEndpoints.has(endpoint)) {
    response.writeHead(400).end(JSON.stringify({ error: 'Invalid endpoint' }));
    return;
  }

  const bodyPayload = rawBody.body && typeof rawBody.body === 'object' ? rawBody.body : rawBody;
  const requestedCountry = typeof rawBody.gl === 'string' && /^[A-Za-z]{2}$/.test(rawBody.gl) ? rawBody.gl.toUpperCase() : 'US';
  const payload = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion,
        hl: 'en',
        gl: requestedCountry,
      },
    },
    ...bodyPayload,
  };
  const upstreamUrl = new URL(`https://music.youtube.com/youtubei/v1/${endpoint}`);
  upstreamUrl.searchParams.set('prettyPrint', 'false');
  const continuation = url.searchParams.get('continuation');
  if (endpoint === 'search' && continuation && continuation.length <= 4096) {
    upstreamUrl.searchParams.set('continuation', continuation);
    upstreamUrl.searchParams.set('ctoken', continuation);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: upstreamHeaders,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const body = await upstream.text();
    response.writeHead(upstream.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    }).end(body);
  } catch {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ error: 'Upstream request failed' }));
  }
}

const localMode = process.argv.includes('--local');
const host = localMode ? '127.0.0.1' : '0.0.0.0';
const ports = localMode ? [3000, 3001] : [Number(process.env.PORT) || 3000];
let portIndex = 0;
let lastActivityAt = Date.now();

const server = createServer(async (request, response) => {
  lastActivityAt = Date.now();
  let url;
  try {
    url = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    response.writeHead(400).end();
    return;
  }

  if (url.pathname === '/api/innertube') {
    await handleInnertube(request, response, url);
    return;
  }

  if (localMode && url.pathname === '/api/local-session' && request.method === 'POST') {
    response.writeHead(204, { 'Cache-Control': 'no-store' }).end();
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ error: 'API route not found' }));
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }

  const candidate = resolve(root, `.${pathname}`);
  if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
    response.writeHead(404).end();
    return;
  }

  let file = candidate;
  try {
    if (!statSync(file).isFile()) file = join(root, 'index.html');
  } catch {
    file = join(root, 'index.html');
  }

  const extension = extname(file);
  response.writeHead(200, {
    'Content-Type': contentTypes.get(extension) ?? 'application/octet-stream',
    'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });

  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  createReadStream(file).pipe(response);
});

function listen() {
  const port = ports[portIndex];
  server.once('error', (error) => {
    if (localMode && error.code === 'EADDRINUSE' && portIndex < ports.length - 1) {
      portIndex += 1;
      listen();
      return;
    }
    if (localMode && error.code === 'EADDRINUSE') {
      process.stderr.write('Local ports 3000 and 3001 are busy. Close one of the apps using them, then run Adeline again.\n');
      process.exitCode = 1;
      return;
    }
    throw error;
  });
  server.listen(port, host, () => {
    const address = server.address();
    if (!address || typeof address === 'string') return;
    const url = `http://localhost:${address.port}`;
    process.stdout.write(`Adeline is running at ${url}\n`);
    if (!process.argv.includes('--open')) return;

    const [command, args] = process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
    const browser = spawn(command, args, { detached: true, stdio: 'ignore' });
    browser.unref();
  });
}

listen();

if (localMode) {
  const idleTimer = setInterval(() => {
    if (Date.now() - lastActivityAt < 45_000) return;
    clearInterval(idleTimer);
    server.close(() => process.exit(0));
  }, 5_000);
  idleTimer.unref();
}
