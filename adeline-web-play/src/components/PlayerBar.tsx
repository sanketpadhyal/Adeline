import { useEffect, useState } from 'react';
import {
  MoveDiagonal2,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '@shared/utils';
import {
  cycleRepeat,
  nextTrack,
  previousTrack,
  setSheetOpen,
  setVolume,
  togglePlay,
  toggleShuffle,
  usePlayer,
} from '../lib/playerStore';
import { toggleLikedSong, useUserStore } from '../lib/userStore';
import PlaybackProgress from './PlaybackProgress';
import { M3Loader } from './M3';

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

export default function PlayerBar() {
  const player = usePlayer();
  const user = useUserStore();
  const song = player.currentSong;
  const [sample, setSample] = useState<{ url: string; color: string } | null>(null);
  const accentColor = sample && sample.url === song?.artworkUrl
    ? sample.color
    : colorFromSeed(song?.id || song?.title || 'adeline');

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
        // Keep the seeded color if canvas access is unavailable.
      }
    };
    img.src = url;
    return () => {
      active = false;
    };
  }, [song?.artworkUrl]);

  if (!song) return null;

  const isLiked = user.likedSongs.some((s) => s.id === song.id && s.liked);
  const duration = Math.max(0, player.duration || 0);
  const current = Math.max(0, player.currentTime || 0);

  return (
    <footer
      className="player-bar"
      style={{ '--song-accent': accentColor } as React.CSSProperties}
    >
      <PlaybackProgress current={current} duration={duration} playing={player.isPlaying} color={accentColor} />

      <div className="ytm-left">
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Previous"
          onClick={() => void previousTrack()}
        >
          <SkipBack size={22} fill="currentColor" />
        </button>
        <button
          type="button"
          className="ytm-play-btn"
          aria-label={player.isPlaying ? 'Pause' : 'Play'}
          onClick={() => void togglePlay()}
        >
          {player.isLoading ? (
            <M3Loader size={24} color="#ffffff" />
          ) : player.isPlaying ? (
            <Pause size={32} fill="currentColor" />
          ) : (
            <Play size={32} fill="currentColor" style={{ marginLeft: 3 }} />
          )}
        </button>
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Next"
          onClick={() => void nextTrack()}
        >
          <SkipForward size={22} fill="currentColor" />
        </button>
        <span className="ytm-time">
          {formatDuration(current)} / {formatDuration(duration)}
        </span>
      </div>

      <div className="ytm-center" onClick={() => setSheetOpen(true)}>
        <button type="button" className="ytm-art-open" aria-label="Open Now Playing">
          <img
            src={song.artworkUrl || '/icon.png'}
            alt={song.title}
            className="ytm-art"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/icon.png';
            }}
          />
          <MoveDiagonal2 size={20} aria-hidden="true" />
        </button>
        <div className="ytm-meta">
          <div className="ytm-title">{song.title}</div>
          <div className="ytm-artist">{song.artistName}</div>
        </div>
        <div className="ytm-meta-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`ytm-icon-btn ${isLiked ? 'active' : ''}`}
            aria-label="Like"
            onClick={() => toggleLikedSong(song)}
          >
            <ThumbsUp size={20} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="ytm-icon-btn" aria-label="More options">
            <MoreVertical size={20} />
          </button>
        </div>
      </div>

      <div className="ytm-right">
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label={player.volume > 0 ? 'Mute' : 'Unmute'}
          onClick={() => setVolume(player.volume > 0 ? 0 : 0.85)}
        >
          {player.volume > 0 ? <Volume2 size={22} /> : <VolumeX size={22} />}
        </button>
        <button
          type="button"
          className={`ytm-cc-btn ${player.sheetOpen && player.activeDrawer === 'lyrics' ? 'active' : ''}`}
          aria-label="Lyrics"
          onClick={() => {
            setSheetOpen(true, 'lyrics');
          }}
        >
          CC
        </button>
        <button
          type="button"
          className={`ytm-icon-btn ${player.repeatMode !== 'off' ? 'active' : ''}`}
          aria-label="Repeat"
          onClick={cycleRepeat}
        >
          {player.repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
        </button>
        <button
          type="button"
          className={`ytm-icon-btn ${player.shuffle ? 'active' : ''}`}
          aria-label="Shuffle"
          onClick={toggleShuffle}
        >
          <Shuffle size={22} />
        </button>
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Expand player"
          onClick={() => setSheetOpen(true)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 7l-7 9h14L12 7z" />
          </svg>
        </button>
      </div>
    </footer>
  );
}
