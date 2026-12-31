import { Clock, Compass, Heart, Home, Library, Menu, Pin, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WebPlaylist } from '@shared/types';
import { usePlaylists, useUserStore } from '../lib/userStore';

export type NavSection = 'home' | 'explore' | 'library' | 'liked' | 'recent';

export default function NavDrawer({
  open,
  active,
  onClose,
  onSelect,
  onCreatePlaylist,
  onSelectPlaylist,
}: {
  open: boolean;
  active: NavSection;
  onClose: () => void;
  onSelect: (section: NavSection) => void;
  onCreatePlaylist?: () => void;
  onSelectPlaylist?: (playlist: WebPlaylist) => void;
}) {
  const playlists = usePlaylists();
  const userStore = useUserStore();
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = setTimeout(() => setRendered(false), 260);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  const likedCount = userStore.likedSongs.filter((s) => s.liked).length;

  return (
    <div className={`nav-drawer-backdrop ${visible ? 'open' : ''}`} onClick={onClose}>
      <aside
        className={`nav-drawer ${visible ? 'open' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-drawer-top">
          <button type="button" className="icon-btn" aria-label="Close menu" onClick={onClose}>
            <Menu size={20} color="#ffffff" />
          </button>
          <div className="brand-lockup" style={{ cursor: 'pointer' }} onClick={() => { onSelect('home'); onClose(); }}>
            <img src="/icon.png" alt="Adeline" />
            <span>
              the <strong>adeline</strong>
            </span>
          </div>
        </div>

        <nav className="nav-drawer-list">
          <button
            type="button"
            className={`nav-drawer-item ${active === 'home' ? 'active' : ''}`}
            onClick={() => { onSelect('home'); onClose(); }}
          >
            <Home size={20} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`nav-drawer-item ${active === 'explore' ? 'active' : ''}`}
            onClick={() => { onSelect('explore'); onClose(); }}
          >
            <Compass size={20} />
            <span>Explore</span>
          </button>
          <button
            type="button"
            className={`nav-drawer-item ${active === 'library' ? 'active' : ''}`}
            onClick={() => { onSelect('library'); onClose(); }}
          >
            <Library size={20} />
            <span>Library</span>
          </button>
          <button
            type="button"
            className={`nav-drawer-item ${active === 'liked' ? 'active' : ''}`}
            onClick={() => { onSelect('liked'); onClose(); }}
          >
            <Heart size={20} />
            <span>Liked</span>
          </button>
          <button
            type="button"
            className={`nav-drawer-item ${active === 'recent' ? 'active' : ''}`}
            onClick={() => { onSelect('recent'); onClose(); }}
          >
            <Clock size={20} />
            <span>Recent</span>
          </button>
        </nav>

        <div className="nav-drawer-divider" />

        <button
          type="button"
          className="nav-drawer-new-btn"
          onClick={() => {
            onCreatePlaylist?.();
            onClose();
          }}
        >
          <Plus size={18} />
          <span>New playlist</span>
        </button>

        <div className="nav-drawer-playlists">
          <button
            type="button"
            className="nav-drawer-pl-item"
            onClick={() => { onSelect('liked'); onClose(); }}
          >
            <div className="nav-drawer-pl-title">Liked music</div>
            <div className="nav-drawer-pl-sub">
              <Pin size={11} />
              <span>Auto playlist · {likedCount}</span>
            </div>
          </button>

          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              className="nav-drawer-pl-item"
              onClick={() => {
                onSelectPlaylist?.(pl);
                onClose();
              }}
            >
              <div className="nav-drawer-pl-title">{pl.name}</div>
              <div className="nav-drawer-pl-sub">{pl.songs.length} tracks</div>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
