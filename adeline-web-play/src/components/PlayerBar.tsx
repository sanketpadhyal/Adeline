import {
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '@shared/utils';
import {
  cycleRepeat,
  nextTrack,
  previousTrack,
  seekTo,
  setActiveDrawer,
  setSheetOpen,
  setVolume,
  togglePlay,
  toggleShuffle,
  usePlayer,
} from '../lib/playerStore';
import { toggleLikedSong, useUserStore } from '../lib/userStore';
import { M3Loader } from './M3';

export default function PlayerBar() {
  const player = usePlayer();
  const user = useUserStore();
  const song = player.currentSong;

  if (!song) return null;

  const isLiked = user.likedSongs.some((s) => s.id === song.id && s.liked);
  const duration = Math.max(0, player.duration || 0);
  const current = Math.max(0, player.currentTime || 0);
  const pct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;

  return (
    <footer className="player-bar">
      <div
        className="ytm-progress-track m3-wavy-track"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          if (duration > 0) seekTo(ratio * duration);
        }}
      >
        <div className="m3-wavy-inactive" />
        <div
          className={`m3-wavy-active ${player.isPlaying ? 'is-playing' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="ytm-left">
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Previous"
          onClick={() => void previousTrack()}
        >
          <SkipBack size={20} fill="currentColor" />
        </button>
        <button
          type="button"
          className="ytm-play-btn"
          aria-label={player.isPlaying ? 'Pause' : 'Play'}
          onClick={() => void togglePlay()}
        >
          {player.isLoading ? (
            <M3Loader size={22} color="#ffffff" />
          ) : player.isPlaying ? (
            <Pause size={26} fill="currentColor" />
          ) : (
            <Play size={26} fill="currentColor" style={{ marginLeft: 2 }} />
          )}
        </button>
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Next"
          onClick={() => void nextTrack()}
        >
          <SkipForward size={20} fill="currentColor" />
        </button>
        <span className="ytm-time">
          {formatDuration(current)} / {formatDuration(duration)}
        </span>
      </div>

      <div className="ytm-center" onClick={() => setSheetOpen(true)}>
        <img
          src={song.artworkUrl || '/icon.png'}
          alt={song.title}
          className="ytm-art"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.src = '/icon.png';
          }}
        />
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
            <ThumbsUp size={17} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="ytm-icon-btn" aria-label="Dislike">
            <ThumbsDown size={17} />
          </button>
          <button type="button" className="ytm-icon-btn" aria-label="More options">
            <MoreVertical size={17} />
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
          {player.volume > 0 ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
        <button
          type="button"
          className={`ytm-cc-btn ${player.activeDrawer === 'lyrics' ? 'active' : ''}`}
          aria-label="Lyrics"
          onClick={() => {
            setSheetOpen(true);
            setActiveDrawer('lyrics');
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
          {player.repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
        </button>
        <button
          type="button"
          className={`ytm-icon-btn ${player.shuffle ? 'active' : ''}`}
          aria-label="Shuffle"
          onClick={toggleShuffle}
        >
          <Shuffle size={19} />
        </button>
        <button
          type="button"
          className="ytm-icon-btn"
          aria-label="Expand player"
          onClick={() => setSheetOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 7l-7 9h14L12 7z" />
          </svg>
        </button>
      </div>
    </footer>
  );
}
