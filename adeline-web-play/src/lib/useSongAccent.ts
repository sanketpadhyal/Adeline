import { useEffect, useState } from 'react';

type AccentSong = {
  id?: string;
  title?: string;
  artworkUrl?: string | null;
};

const SONG_WAVE_PALETTE = [
  '#ffb49a',
  '#93c5fd',
  '#c4b5fd',
  '#86efac',
  '#fde68a',
  '#f9a8d4',
  '#67e8f9',
  '#fca5a5',
  '#a5b4fc',
  '#6ee7b7',
  '#fcd34d',
  '#d8b4fe',
];

function colorFromSeed(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return SONG_WAVE_PALETTE[h % SONG_WAVE_PALETTE.length];
}

export function useSongAccent(song: AccentSong | null | undefined): string {
  const [sample, setSample] = useState<{ url: string; color: string } | null>(null);
  const fallback = colorFromSeed(song?.id || song?.title || 'adeline');
  const accentColor = sample && sample.url === song?.artworkUrl ? sample.color : fallback;

  useEffect(() => {
    const url = song?.artworkUrl;
    if (!url) return;
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      try {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          const lum = pr * 0.299 + pg * 0.587 + pb * 0.114;
          if (lum > 32 && lum < 235) {
            r += pr;
            g += pg;
            b += pb;
            count++;
          }
        }
        if (count === 0) return;
        const mix = (v: number) => Math.round(v / count + (255 - v / count) * 0.35);
        setSample({ url, color: `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})` });
      } catch {
        // Keep seeded fallback color if canvas access is unavailable.
      }
    };
    img.src = url;
    return () => {
      active = false;
    };
  }, [song?.artworkUrl]);

  return accentColor;
}
