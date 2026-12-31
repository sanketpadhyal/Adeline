import { Ellipsis, ListMusic, Mic2, Star, Trash2, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatDuration, upgradeArtworkUrl } from '@shared/utils';
import { playSong, removeFromQueue, seekTo, setActiveDrawer, setSheetOpen, usePlayer } from '../lib/playerStore';
import { Transport, VolumeControl } from './PlayerControls';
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

function Timeline() {
  const { currentTime, duration } = usePlayer();
  const [preview, setPreview] = useState<number | null>(null);
  const time = Math.min(preview ?? currentTime, duration);
  return (
    <div className="sheet-timeline">
      <input type="range" className="player-range" min="0" max={duration || 1} step="any"
        disabled={!duration} value={time} aria-label="Seek" aria-valuetext={formatDuration(time)}
        style={{ backgroundSize: `${duration ? time / duration * 100 : 0}% 4px, 100% 4px` }}
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
        onChange={e => {
          const value = e.currentTarget.valueAsNumber;
          if (e.currentTarget.matches(':active')) setPreview(value);
          else seekTo(value);
        }}
        onPointerUp={e => { seekTo(e.currentTarget.valueAsNumber); setPreview(null); }}
        onPointerCancel={() => setPreview(null)}
        onBlur={() => setPreview(null)}
      />
      <div><span>{formatDuration(time)}</span><span>-{formatDuration(duration - time)}</span></div>
    </div>
  );
}

export function NowPlayingSheet() {
  const { sheetOpen, currentSong: song, activeDrawer } = usePlayer();
  const user = useUserStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const hasSong = Boolean(song);
  const menu = useRef<HTMLDetailsElement>(null);

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel || (!sheetOpen && !panel.open)) return;
    const wasOpen = panel.open;
    if (!wasOpen) panel.showModal();
    if (menu.current) menu.current.open = false;

    // Continue from the visible position when a user changes direction mid-slide.
    const height = panel.offsetHeight;
    const start = wasOpen ? panel.getBoundingClientRect().top : height;
    const end = sheetOpen ? 0 : height;
    const distance = Math.abs(end - start) / height;
    if (distance < 0.001 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.style.transform = sheetOpen ? 'none' : 'translateY(100%)';
      if (!sheetOpen) panel.close();
      return;
    }

    panel.style.transform = sheetOpen ? 'none' : 'translateY(100%)';
    const slide = panel.animate(
      [{ transform: `translate3d(0,${start}px,0)` }, { transform: `translate3d(0,${end}px,0)` }],
      {
        duration: (sheetOpen ? 440 : 320) * Math.sqrt(distance),
        easing: sheetOpen ? 'cubic-bezier(.22,.8,.22,1)' : 'cubic-bezier(.32,.12,.32,1)',
      },
    );
    slide.onfinish = () => {
      if (!sheetOpen) panel.close();
    };
    return () => {
      slide.onfinish = null;
      if (slide.playState === 'running') slide.commitStyles();
      slide.cancel();
    };
  }, [sheetOpen, hasSong]);

  if (!song) return null;
  const isLiked = user.likedSongs.some(s => s.id === song.id && s.liked);
  const album = user.playedSongsHistory.find(s => s.id === song.id)?.albumTitle;
  const art = song.artworkUrl || '/icon.png';
  const viewingList = activeDrawer !== 'none';

  return (
    <dialog className="sheet-overlay" ref={dialog} aria-label="Now Playing"
      onCancel={event => {
        event.preventDefault();
        if (menu.current?.open) menu.current.open = false;
        else setSheetOpen(false);
      }}
      onPointerDown={event => {
        if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
      }}>
      <div className="sheet-colors" aria-hidden="true" key={art}>
        <img src={art} alt="" /><img src={art} alt="" />
      </div>
      <button className="sheet-close" aria-label="Close" onClick={() => setSheetOpen(false)}><X size={31} strokeWidth={1.6} /></button>
      <div className={`sheet-split ${viewingList ? 'has-panel' : ''}`}>
        <div className="sheet-body">
          <img className="sheet-cover" key={art} src={upgradeArtworkUrl(art, 1200).replace('544x544bb', '1200x1200bb')}
            alt={song.title} referrerPolicy="no-referrer"
            onError={e => {
              const image = e.currentTarget;
              if (image.getAttribute('src') !== '/icon.png') image.src = image.getAttribute('src') === art ? '/icon.png' : art;
            }} />
          <div className="sheet-info">
            <div className="track-copy">
              <strong>{song.title}</strong>
              <span>{song.artistName}{album && ` — ${album}`}</span>
            </div>
            <button aria-label="Favorite" aria-pressed={isLiked} onClick={() => toggleLikedSong(song)}>
              <Star size={17} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
            <details ref={menu} onBlur={e => {
              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
            }}>
              <summary aria-label="More options"><Ellipsis size={18} /></summary>
              <div className="track-options" onClick={() => { if (menu.current) menu.current.open = false; }}>
                <button onClick={() => setActiveDrawer('lyrics')}><span>Lyrics</span><Mic2 size={15} /></button>
                <button onClick={() => setActiveDrawer('queue')}><span>Queue</span><ListMusic size={15} /></button>
              </div>
            </details>
          </div>
          <Timeline key={song.id} />
          <Transport />
          <VolumeControl />
        </div>

        <aside className="sheet-side-panel" aria-hidden={!viewingList}>
          <div className="sheet-side-head">
            <button
              type="button"
              className={`sheet-side-tab ${activeDrawer === 'queue' ? 'active' : ''}`}
              onClick={() => setActiveDrawer('queue')}
            >
              Up Next
            </button>
            <button
              type="button"
              className={`sheet-side-tab ${activeDrawer === 'lyrics' ? 'active' : ''}`}
              onClick={() => setActiveDrawer('lyrics')}
            >
              Lyrics
            </button>
            <button
              type="button"
              className="sheet-side-close"
              aria-label="Close panel"
              onClick={() => setActiveDrawer('none')}
            >
              <X size={16} />
            </button>
          </div>
          <div className="sheet-side-scroll">
            {activeDrawer === 'lyrics' ? <LyricsBody /> : activeDrawer === 'queue' ? <QueueBody /> : null}
          </div>
        </aside>
      </div>
    </dialog>
  );
}
