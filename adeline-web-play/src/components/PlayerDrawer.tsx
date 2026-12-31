import { Download, Ellipsis, ListMusic, Mic2, ThumbsUp, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { upgradeArtworkUrl } from '@shared/utils';
import { playSong, seekTo, setActiveDrawer, setSheetOpen, usePlayer } from '../lib/playerStore';
import { Transport, VolumeControl } from './PlayerControls';
import { toggleLikedSong, useUserStore } from '../lib/userStore';
import { useSongAccent } from '../lib/useSongAccent';
import PlaybackProgress from './PlaybackProgress';
import { M3Loader } from './M3';

function LyricsBody() {
  const player = usePlayer();
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const currentMs = player.currentTime * 1000;

  let activeIdx = -1;
  if (player.lyrics?.timed.length) {
    for (let i = 0; i < player.lyrics.timed.length; i += 1) {
      if (player.lyrics.timed[i].timeMs <= currentMs) activeIdx = i;
      else break;
    }
  }

  useEffect(() => {
    const line = activeRef.current;
    const scroller = line?.closest('.sheet-side-scroll');
    if (!line || !scroller) return;
    const offset = line.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTo({
      top: scroller.scrollTop + offset - (scroller.clientHeight - line.offsetHeight) / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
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
            aria-current={i === activeIdx ? 'true' : undefined}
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
      <p className="lyrics-timing-note">Timing unavailable for these lyrics</p>
      {player.lyrics.lines.map((line, i) => (
        <button key={i} type="button" className="lyric-line untimed"
          aria-pressed={selectedLine === i} onClick={() => setSelectedLine(i)}>
          {line}
        </button>
      ))}
    </div>
  );
}

export function QueueBody() {
  const player = usePlayer();

  if (player.queue.length === 0) {
    return <div className="empty-state">Queue is empty. Play any song to build your queue.</div>;
  }

  return (
    <div className="track-list">
      {player.queue.map((song, idx) => {
        const isActive = idx === player.index;
        return (
          <button
            type="button"
            aria-current={isActive ? 'true' : undefined}
            key={`${song.id}-${idx}`}
            className={`track-row ${isActive ? 'active' : ''}`}
            onClick={() => void playSong(song, player.queue)}
          >
            <img src={song.artworkUrl || '/icon.png'} alt={song.title} className="track-thumb" />
            <div className="track-meta">
              <div className="track-title">{song.title}</div>
              <div className="track-artist">{song.artistName}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Timeline({ color }: { color: string }) {
  const { currentTime, duration, isPlaying, sheetOpen } = usePlayer();
  return (
    <div className="sheet-timeline">
      <PlaybackProgress current={currentTime} duration={duration} playing={sheetOpen && isPlaying}
        color={color} showTimes showHandle />
    </div>
  );
}

export function NowPlayingSheet() {
  const { sheetOpen, currentSong: song, activeDrawer } = usePlayer();
  const user = useUserStore();
  const accentColor = useSongAccent(song);
  const dialog = useRef<HTMLDialogElement>(null);
  const hasSong = Boolean(song);
  const menu = useRef<HTMLDetailsElement>(null);

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel || (!sheetOpen && !panel.open)) return;
    const wasOpen = panel.open;
    if (!wasOpen) panel.showModal();
    if (menu.current) menu.current.open = false;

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
      style={{ '--song-accent': accentColor } as React.CSSProperties}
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
            onLoad={event => {
              if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
              event.currentTarget.animate(
                [{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'scale(1)' }],
                { duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)' },
              );
            }}
            onError={e => {
              const image = e.currentTarget;
              if (image.getAttribute('src') !== '/icon.png') image.src = image.getAttribute('src') === art ? '/icon.png' : art;
            }} />
          <div className="sheet-info">
            <div className="track-copy" key={song.id}>
              <strong>{song.title}</strong>
              <span>{song.artistName}{album && ` — ${album}`}</span>
            </div>
            <button aria-label="Like" aria-pressed={isLiked} onClick={() => toggleLikedSong(song)}>
              <ThumbsUp size={17} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
            <button type="button" className="sheet-download" aria-label="Download unavailable"
              title="Download unavailable for this track" disabled>
              <Download size={17} />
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
          <Timeline key={song.id} color={accentColor} />
          <Transport />
          <VolumeControl />
        </div>

        <aside className="sheet-side-panel" aria-hidden={!viewingList}>
          <div className="sheet-side-head" data-tab={activeDrawer}>
            <button
              type="button"
              className={`sheet-side-tab ${activeDrawer === 'queue' ? 'active' : ''}`}
              onClick={() => { if (activeDrawer !== 'queue') setActiveDrawer('queue'); }}
              aria-pressed={activeDrawer === 'queue'}
            >
              Up Next
            </button>
            <button
              type="button"
              className={`sheet-side-tab ${activeDrawer === 'lyrics' ? 'active' : ''}`}
              onClick={() => { if (activeDrawer !== 'lyrics') setActiveDrawer('lyrics'); }}
              aria-pressed={activeDrawer === 'lyrics'}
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
          <div className="sheet-side-scroll" key={activeDrawer}>
            {activeDrawer === 'lyrics' ? <LyricsBody key={song.id} /> : activeDrawer === 'queue' ? <QueueBody /> : null}
          </div>
        </aside>
      </div>
    </dialog>
  );
}
