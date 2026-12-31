import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import innertubeHandler from './api/innertube';
import streamHandler from './api/stream';

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += String(chunk);
    });
    req.on('end', () => resolve(data));
  });
}

function createVercelAdapter(res: ServerResponse) {
  const origSetHeader = res.setHeader.bind(res);
  const origEnd = res.end.bind(res);
  const adapter: Record<string, unknown> = {
    status(code: number) {
      res.statusCode = code;
      return adapter;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      origSetHeader(name, value);
      return adapter;
    },
    json(payload: unknown) {
      if (!res.getHeader('Content-Type')) {
        origSetHeader('Content-Type', 'application/json');
      }
      origEnd(JSON.stringify(payload));
      return adapter;
    },
    send(payload: string | Buffer) {
      origEnd(payload);
      return adapter;
    },
    end(chunk?: unknown) {
      origEnd(chunk as never);
      return adapter;
    },
  };
  return Object.assign(res, adapter);
}

function localApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const url = new URL(req.url, 'http://localhost');
        const query: Record<string, string> = {};
        url.searchParams.forEach((v, k) => {
          query[k] = v;
        });

        const bodyText = req.method === 'POST' ? await readBody(req) : '';
        const mockReq = Object.assign(req, {
          query,
          body: bodyText ? JSON.parse(bodyText) : {},
        });
        const mockRes = createVercelAdapter(res);

        if (url.pathname === '/api/innertube') {
          await innertubeHandler(mockReq as never, mockRes as never);
          return;
        }
        if (url.pathname === '/api/stream') {
          await streamHandler(mockReq as never, mockRes as never);
          return;
        }
        return next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  resolve: {
    alias: [
      {
        find: /^@shared\//,
        replacement: `${path.resolve(__dirname, 'src/shared')}/`,
      },
    ],
  },
  server: {
    port: 5173,
  },
});
