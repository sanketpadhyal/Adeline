export function queueTarget(
  index: number,
  delta: 1 | -1,
  length: number,
  shuffle: boolean,
  repeatMode: 'off' | 'all' | 'one' = 'off',
) {
  if (length <= 0) return -1;
  if (delta > 0 && repeatMode === 'one') return index;
  if (delta > 0 && shuffle && length > 1) {
    const target = Math.floor(Math.random() * (length - 1));
    return target >= index ? target + 1 : target;
  }
  const target = index + delta;
  if (target >= length) return repeatMode === 'all' ? 0 : -1;
  if (target < 0) return repeatMode === 'all' ? length - 1 : 0;
  return target;
}

export function parseLrc(lrc: string): { lines: string[]; timed: { timeMs: number; text: string }[] } {
  const lines: string[] = [];
  const timed: { timeMs: number; text: string }[] = [];
  const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of lrc.split('\n')) {
    const matches = [...rawLine.matchAll(tagRe)];
    if (matches.length === 0) continue;
    const text = rawLine.replace(tagRe, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const min = Number(m[1] ?? 0);
      const sec = Number(m[2] ?? 0);
      const fracRaw = m[3] ?? '0';
      const ms = fracRaw.length === 3 ? Number(fracRaw) : Number(fracRaw.padEnd(2, '0')) * 10;
      const timeMs = (min * 60 + sec) * 1000 + ms;
      timed.push({ timeMs, text });
    }
  }
  timed.sort((a, b) => a.timeMs - b.timeMs);
  for (const item of timed) lines.push(item.text);
  return { lines, timed };
}

export function cleanTrackTitle(title: string): string {
  return title
    .replace(/\(From\s+"[^"]*"\)/gi, '')
    .replace(/\(feat\.[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDurationCompact(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

export function upgradeArtworkUrl(url?: string, size = 544): string {
  if (!url) return '';
  const clean = url.startsWith('//') ? `https:${url}` : url;
  if (clean.includes('googleusercontent.com') || clean.includes('ggpht.com')) {
    return clean.replace(/=w\d+-h\d+[^&]*/, `=w${size}-h${size}-l90-rj`).replace(/=s\d+[^&]*/, `=s${size}-rj`);
  }
  return clean
    .replace('100x100bb', `${size}x${size}bb`)
    .replace('120x120bb', `${size}x${size}bb`)
    .replace('240x240bb', `${size}x${size}bb`)
    .replace('300x300bb', `${size}x${size}bb`);
}
