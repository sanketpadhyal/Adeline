import { Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { nextTrack, previousTrack, seekTo, togglePlay, usePlayer } from '../lib/playerStore';

export default function MediaControlPopover({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const player = usePlayer();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('[aria-label="AirPlay"]')) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open, onClose]);

  if (!open) return null;

  const song = player.currentSong;
  const duration = Math.max(0, player.duration || 0);
  const current = Math.max(0, player.currentTime || 0);
  const pct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;

  return (
    <div ref={ref} className="media-popover" role="dialog" aria-label="Now Playing Controls">
      <div className="media-popover-card">
        <div className="media-popover-top">
          <img
            src={song?.artworkUrl || '/icon.png'}
            alt={song?.title || 'Adeline'}
            className="media-popover-art"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/icon.png';
            }}
          />
          <div className="media-popover-info">
            <div className="media-popover-source">
              <img src="/icon.png" alt="" />
              <span>the adeline</span>
            </div>
            <div className="media-popover-title">{song?.title || 'Nothing playing'}</div>
            <div className="media-popover-artist">{song?.artistName || 'Pick a song to start'}</div>
          </div>
          <button
            type="button"
            className="media-popover-play-btn"
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            onClick={() => void togglePlay()}
          >
            {player.isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
        </div>

        <div className="media-popover-controls">
          <button
            type="button"
            className="media-popover-ctrl"
            aria-label="Previous"
            onClick={() => void previousTrack()}
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="media-popover-ctrl"
            aria-label="Back 10 seconds"
            onClick={() => seekTo(Math.max(0, current - 10))}
          >
            <RotateCcw size={16} />
          </button>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={duration > 0 ? current : 0}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="media-popover-range"
            style={{
              background: `linear-gradient(90deg, #b8c7ff ${pct}%, rgba(255,255,255,0.22) ${pct}%)`,
            }}
            aria-label="Seek"
          />
          <button
            type="button"
            className="media-popover-ctrl"
            aria-label="Forward 10 seconds"
            onClick={() => seekTo(Math.min(duration || current + 10, current + 10))}
          >
            <RotateCw size={16} />
          </button>
          <button
            type="button"
            className="media-popover-ctrl"
            aria-label="Next"
            onClick={() => void nextTrack()}
          >
            <SkipForward size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
