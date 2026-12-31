import {
  ChevronUp,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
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

  return (
    <footer className="player-bar">
      <div className="player-now">
        <img
          src={song.artworkUrl || '/icon.png'}
          alt={song.title}
          className="player-art"
          onClick={() => setSheetOpen(true)}
        />
        <div className="track-meta" style={{ cursor: 'pointer' }} onClick={() => setSheetOpen(true)}>
          <div className="track-title">{song.title}</div>
          <div className="track-artist">{player.error ? player.error : song.artistName}</div>
        </div>
        <button
          type="button"
          className={`icon-btn ${isLiked ? 'liked' : ''}`}
          aria-label="Toggle favourite"
          onClick={() => toggleLikedSong(song)}
        >
          <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="player-center">
        <div className="player-controls">
          <button
            type="button"
            className={`icon-btn ${player.shuffle ? 'active' : ''}`}
            aria-label="Shuffle"
            onClick={toggleShuffle}
          >
            <Shuffle size={17} />
          </button>
          <button type="button" className="icon-btn" aria-label="Previous" onClick={() => void previousTrack()}>
            <SkipBack size={20} />
          </button>
          <button
            type="button"
            className="play-circle accent"
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            onClick={() => void togglePlay()}
          >
            {player.isLoading ? (
              <M3Loader size={20} color="#0b0b0c" />
            ) : player.isPlaying ? (
              <Pause size={20} />
            ) : (
              <Play size={20} fill="currentColor" />
            )}
          </button>
          <button type="button" className="icon-btn" aria-label="Next" onClick={() => void nextTrack()}>
            <SkipForward size={20} />
          </button>
          <button
            type="button"
            className={`icon-btn ${player.repeatMode !== 'off' ? 'active' : ''}`}
            aria-label="Repeat"
            onClick={cycleRepeat}
          >
            {player.repeatMode === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>

        <div className="progress-row">
          <span>{formatDuration(player.currentTime)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, player.duration)}
            value={Math.min(player.currentTime, player.duration || 1)}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="range-slider"
            aria-label="Seek"
          />
          <span>{formatDuration(player.duration)}</span>
        </div>
      </div>

      <div className="player-right">
        <button
          type="button"
          className={`icon-btn ${player.activeDrawer === 'lyrics' ? 'active' : ''}`}
          aria-label="Lyrics"
          onClick={() => setActiveDrawer('lyrics')}
        >
          <Mic2 size={18} />
        </button>
        <button
          type="button"
          className={`icon-btn ${player.activeDrawer === 'queue' ? 'active' : ''}`}
          aria-label="Queue"
          onClick={() => setActiveDrawer('queue')}
        >
          <ListMusic size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={player.volume === 0 ? 'Unmute' : 'Mute'}
          onClick={() => setVolume(player.volume === 0 ? 0.9 : 0)}
        >
          {player.volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={player.volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="volume-slider"
          aria-label="Volume"
        />
        <button
          type="button"
          className="icon-btn"
          aria-label="Expand player"
          onClick={() => setSheetOpen(true)}
        >
          <ChevronUp size={18} />
        </button>
      </div>
    </footer>
  );
}
