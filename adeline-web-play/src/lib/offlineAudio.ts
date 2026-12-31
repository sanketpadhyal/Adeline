import type { StoredSong } from '@shared/types';

const cacheName = 'adeline-offline-audio';
const offlinePrefix = 'offline:';

export function isOfflineAudio(song: StoredSong): boolean {
  return song.id.startsWith(offlinePrefix);
}

function trackFromUrl(url: URL): StoredSong {
  const name = url.searchParams.get('name') ?? 'Audio file';
  return {
    id: offlinePrefix + url.search,
    title: name.replace(/\.[^.]+$/, ''),
    artistName: 'Local audio',
    artworkUrl: '/icon.png',
  };
}

function trackUrl(song: StoredSong): string {
  const url = new URL('/offline-audio', location.origin);
  url.search = song.id.slice(offlinePrefix.length);
  return url.href;
}

export async function listOfflineAudio(): Promise<StoredSong[]> {
  const cache = await caches.open(cacheName);
  return (await cache.keys()).map(request => trackFromUrl(new URL(request.url))).reverse();
}

export async function importOfflineAudio(file: File): Promise<void> {
  if (!file.size || (!file.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|flac|ogg|opus|webm)$/i.test(file.name))) {
    throw new Error('Choose a supported audio file.');
  }
  const url = new URL('/offline-audio', location.origin);
  url.search = new URLSearchParams({ name: file.name, size: String(file.size), modified: String(file.lastModified) }).toString();
  const cache = await caches.open(cacheName);
  if (!(await cache.match(url.href))) {
    await cache.put(url.href, new Response(file, { headers: { 'Content-Type': file.type || 'application/octet-stream' } }));
  }
}

export async function readOfflineAudio(song: StoredSong): Promise<Blob | null> {
  const cache = await caches.open(cacheName);
  const response = await cache.match(trackUrl(song));
  return response ? response.blob() : null;
}

export async function removeOfflineAudio(song: StoredSong): Promise<void> {
  const cache = await caches.open(cacheName);
  await cache.delete(trackUrl(song));
}
