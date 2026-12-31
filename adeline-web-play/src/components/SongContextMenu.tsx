import { Download, ThumbsUp, ListMusic, Share } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { StoredSong } from '@shared/types';
import QueuePanel from './QueuePanel';
import { toggleLikedSong, useUserStore } from '../lib/userStore';

export type ContextMenuState = {
  song: StoredSong;
  x: number;
  y: number;
};

export default function SongContextMenu(props: { menu: ContextMenuState | null; onClose: () => void }) {
  const [queueSong, setQueueSong] = useState<StoredSong | null>(null);
  return (
    <>
      <SongMenu {...props} onQueue={setQueueSong} />
      <QueuePanel song={queueSong} onClose={() => setQueueSong(null)} />
    </>
  );
}

function SongMenu({
  menu,
  onClose,
  onQueue,
}: {
  menu: ContextMenuState | null;
  onClose: () => void;
  onQueue: (song: StoredSong) => void;
}) {
  const user = useUserStore();
  const ref = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onScroll = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const { song } = menu;
  const isLiked = user.likedSongs.some((s) => s.id === song.id && s.liked);
  const menuW = 202;
  const menuH = 146;
  const left = Math.max(12, Math.min(menu.x, window.innerWidth - menuW - 12));
  const top = Math.max(12, Math.min(menu.y, window.innerHeight - menuH - 12));

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}?q=${encodeURIComponent(`${song.title} ${song.artistName}`)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: song.title, text: song.artistName, url: shareUrl });
        onClose();
        return;
      } catch {
        onClose();
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(onClose, 520);
    } catch {
      onClose();
    }
  };

  return (
    <div
      ref={ref}
      className="apple-ctx-menu"
      style={{ left, top }}
      role="menu"
      aria-label={`Options for ${song.title}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" className="apple-ctx-item" role="menuitem" onClick={() => void handleShare()}>
        <span>{copied ? 'Link Copied' : 'Share'}</span>
        <Share size={16} />
      </button>
      <button
        type="button"
        className="apple-ctx-item"
        role="menuitem"
        onClick={() => {
          toggleLikedSong(song);
          onClose();
        }}
      >
        <span>{isLiked ? 'Remove from Liked' : 'Add to Liked songs'}</span>
        <ThumbsUp size={16} fill={isLiked ? 'currentColor' : 'none'} />
      </button>
      <button type="button" className="apple-ctx-item" role="menuitem" onClick={onClose}>
        <span>Download</span>
        <Download size={16} />
      </button>
      <button
        type="button"
        className="apple-ctx-item"
        role="menuitem"
        onClick={() => {
          onQueue(song);
          onClose();
        }}
      >
        <span>Go to Queue</span>
        <ListMusic size={16} />
      </button>
    </div>
  );
}
