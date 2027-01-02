const apiOrigin = import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '') ?? '';
const streamOrigin = import.meta.env.VITE_STREAM_API_ORIGIN?.replace(/\/+$/, '') ?? apiOrigin;

export function apiUrl(path: string): string {
  return `${apiOrigin}${path.startsWith('/') ? path : `/${path}`}`;
}

export function streamUrl(path: string): string {
  return `${streamOrigin}${path.startsWith('/') ? path : `/${path}`}`;
}
