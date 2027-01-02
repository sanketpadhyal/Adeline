const apiOrigin = import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '') ?? '';

export function apiUrl(path: string): string {
  return `${apiOrigin}${path.startsWith('/') ? path : `/${path}`}`;
}
