import {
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
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '@shared/utils';
import {
  cycleRepeat,
  nextTrack,
  playSong,
  previousTrack,
  removeFromQueue,
  seekTo,
  setActiveDrawer,
  setSheetOpen,
  togglePlay,
  toggleShuffle,
  usePlayer,
} from '../lib/playerStore';
import { toggleLikedSong, useUserStore } from '../lib/userStore';
import { M3Loader } from './M3';

function LyricsBody() {
  const player = usePlayer();
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const currentMs = player.currentTime * 1000;

  let activeIdx = -1;
  if (player.lyrics?.timed.length) {
    for (let i = 0; i < player.lyrics.timed.length; i += 1) {
      if (player.lyrics.timed[i].timeMs <= currentMs) activeIdx = i;
      else break;
    }
  }

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx]);

  if (player.lyricsLoading) {
    return (
      <div className="empty-state">
        <M3Loader size={28} label="Loading lyrics..." />
      </div>
    );
  }

  if (!player.lyrics || player.lyrics.lines.length === 0) {
    return <div className="empty-state">No synced lyrics available for this track.</div>;
  }

  if (player.lyrics.timed.length > 0) {
    return (
      <div className="lyrics-list">
        {player.lyrics.timed.map((line, i) => (
          <button
            key={`${line.timeMs}-${i}`}
            ref={i === activeIdx ? activeRef : undefined}
            type="button"
            className={`lyric-line ${i === activeIdx ? 'active' : ''}`}
            onClick={() => seekTo(line.timeMs / 1000)}
          >
            {line.text}
          </button>
        ))}
        {player.lyrics.source && (
          <div style={{ fontSize: 12, color: 'var(--subtle)', marginTop: 12 }}>{player.lyrics.source}</div>
        )}
      </div>
    );
  }

  return (
    <div className="lyrics-list">
      {player.lyrics.lines.map((line, i) => (
        <div key={i} className="lyric-line" style={{ color: 'var(--text)' }}>
          {line}
        </div>
      ))}
    </div>
  );
}

function QueueBody() {
  const player = usePlayer();

  if (player.queue.length === 0) {
    return <div className="empty-state">Queue is empty. Play any song to build your queue.</div>;
  }

  return (
    <div className="track-list">
      {player.queue.map((song, idx) => {
        const isActive = idx === player.index;
        return (
          <div
            key={`${song.id}-${idx}`}
            className={`track-row ${isActive ? 'active' : ''}`}
            onClick={() => void playSong(song, player.queue)}
          >
            <img src={song.artworkUrl || '/icon.png'} alt={song.title} className="track-thumb" />
            <div className="track-meta">
              <div className="track-title">{song.title}</div>
              <div className="track-artist">{song.artistName}</div>
            </div>
            {!isActive && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove from queue"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFromQueue(idx);
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DesktopDrawer() {
  const player = usePlayer();
  if (player.activeDrawer === 'none' || !player.currentSong) return null;

  return (
    <aside className="drawer-panel">
      <div className="drawer-header">
        <span>{player.activeDrawer === 'lyrics' ? 'Synced Lyrics' : 'Up Next'}</span>
        <button type="button" className="icon-btn" onClick={() => setActiveDrawer('none')}>
          <X size={18} />
        </button>
      </div>
      <div className="drawer-body">
        {player.activeDrawer === 'lyrics' ? <LyricsBody /> : <QueueBody />}
      </div>
    </aside>
  );
}

export function NowPlayingSheet({ onOpenArtist }: { onOpenArtist: (name: string) => void }) {
  const player = usePlayer();
  const user = useUserStore();
  const [tab, setTab] = useState<'player' | 'lyrics' | 'queue'>('player');

  if (!player.sheetOpen || !player.currentSong) return null;

  const song = player.currentSong;
  const isLiked = user.likedSongs.some((s) => s.id === song.id && s.liked);

  return (
    <div className="sheet-overlay" style={{ overflow: 'hidden' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '-40px',
          backgroundImage: `url(${song.artworkUrl || '/icon.png'})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'blur(72px) saturate(160%) brightness(0.42)',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => setSheetOpen(false)}>
          <X size={24} />
        </button>
        <div className="pill-tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`pill-tab ${tab === 'player' ? 'active' : ''}`}
            onClick={() => setTab('player')}
          >
            Playing
          </button>
          <button
            type="button"
            className={`pill-tab ${tab === 'lyrics' ? 'active' : ''}`}
            onClick={() => setTab('lyrics')}
          >
            <Mic2 size={14} style={{ display: 'inline', marginRight: 5 }} />
            Lyrics
          </button>
          <button
            type="button"
            className={`pill-tab ${tab === 'queue' ? 'active' : ''}`}
            onClick={() => setTab('queue')}
          >
            <ListMusic size={14} style={{ display: 'inline', marginRight: 5 }} />
            Queue
          </button>
        </div>
        <div style={{ width: 34 }} />
      </div>

      {tab === 'player' && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 20,
            maxWidth: 460,
            width: '100%',
            margin: '0 auto',
          }}
        >
          <img
            src={song.artworkUrl || '/icon.png'}
            alt={song.title}
            style={{
              width: 'min(82vw, 48vh, 420px)',
              height: 'min(82vw, 48vh, 420px)',
              borderRadius: 14,
              objectFit: 'cover',
              boxShadow: '0 28px 72px rgba(0, 0, 0, 0.52)',
            }}
          />

          <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {song.title}
              </div>
              <button
                type="button"
                style={{ fontSize: 15, color: 'var(--muted)', marginTop: 4 }}
                onClick={() => {
                  setSheetOpen(false);
                  onOpenArtist(song.artistName);
                }}
              >
                {song.artistName}
              </button>
            </div>
            <button
              type="button"
              className={`icon-btn ${isLiked ? 'liked' : ''}`}
              onClick={() => toggleLikedSong(song)}
            >
              <Heart size={24} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="progress-row" style={{ width: '100%' }}>
            <span>{formatDuration(player.currentTime)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, player.duration)}
              value={Math.min(player.currentTime, player.duration || 1)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="range-slider"
            />
            <span>{formatDuration(player.duration)}</span>
          </div>

          <div className="player-controls" style={{ gap: 22 }}>
            <button
              type="button"
              className={`icon-btn ${player.shuffle ? 'active' : ''}`}
              onClick={toggleShuffle}
            >
              <Shuffle size={22} />
            </button>
            <button type="button" className="icon-btn" onClick={() => void previousTrack()}>
              <SkipBack size={28} />
            </button>
            <button
              type="button"
              className="play-circle accent"
              style={{ width: 64, height: 64 }}
              onClick={() => void togglePlay()}
            >
              {player.isLoading ? (
                <M3Loader size={28} color="#0b0b0c" />
              ) : player.isPlaying ? (
                <Pause size={28} />
              ) : (
                <Play size={28} fill="currentColor" />
              )}
            </button>
            <button type="button" className="icon-btn" onClick={() => void nextTrack()}>
              <SkipForward size={28} />
            </button>
            <button
              type="button"
              className={`icon-btn ${player.repeatMode !== 'off' ? 'active' : ''}`}
              onClick={cycleRepeat}
            >
              {player.repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
            </button>
          </div>
        </div>
      )}

      {tab === 'lyrics' && (
        <div style={{ flex: 1, maxWidth: 620, width: '100%', margin: '0 auto', overflowY: 'auto' }}>
          <LyricsBody />
        </div>
      )}

      {tab === 'queue' && (
        <div style={{ flex: 1, maxWidth: 620, width: '100%', margin: '0 auto', overflowY: 'auto' }}>
          <QueueBody />
        </div>
      )}
      </div>
    </div>
  );
}
