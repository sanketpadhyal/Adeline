import { Play, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { StoredSong } from '@shared/types';
import { playSong, usePlayer } from '../lib/playerStore';
import { QueueBody } from './PlayerDrawer';

export default function QueuePanel({ song, onClose }: { song: StoredSong | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { queue } = usePlayer();

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (song && panel && !panel.open) panel.showModal();
  }, [song]);

  function close() {
    const panel = dialog.current;
    if (!panel?.open) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) panel.close();
    else panel.dataset.closing = 'true';
  }

  const selectedOutsideQueue = song && !queue.some(item =>
    item.id === song.id || (item.videoId && item.videoId === song.videoId));

  return (
    <dialog ref={dialog} className="queue-dialog" aria-label="Up Next"
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === 'queue-panel-out') event.currentTarget.close();
      }}
      onClose={event => { delete event.currentTarget.dataset.closing; onClose(); }}>
      <div className="queue-dialog-content">
        <header>
          <h2>Up Next</h2>
          <button type="button" className="icon-btn" aria-label="Close queue" onClick={close}><X size={21} /></button>
        </header>
        {selectedOutsideQueue && (
          <button type="button" className="track-row queue-selected-track" onClick={() => void playSong(song)}>
            <img className="track-thumb" src={song.artworkUrl || '/icon.png'} alt="" />
            <span className="track-meta">
              <span className="track-title">{song.title}</span>
              <span className="track-artist">{song.artistName}</span>
            </span>
            <Play size={17} fill="currentColor" aria-label="Play selected song" />
          </button>
        )}
        <div className="queue-dialog-list"><QueueBody /></div>
      </div>
    </dialog>
  );
}
