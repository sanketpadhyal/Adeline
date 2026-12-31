import { useState } from 'react';
import {
  Home,
  Compass,
  Library,
  Heart,
  Clock,
  Plus,
  Pin,
} from 'lucide-react';
import { createPlaylist, usePlaylists, useUserStore } from '../lib/userStore';

export type NavSection = 'home' | 'explore' | 'library' | 'liked' | 'recent';

type Props = {
  expanded: boolean;
  active: NavSection;
  onSelect: (section: NavSection) => void;
};

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'liked', label: 'Liked', icon: Heart },
  { id: 'recent', label: 'Recent', icon: Clock },
];

export function NavDrawer({ expanded, active, onSelect }: Props) {
  const playlists = usePlaylists();
  const userStore = useUserStore();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    createPlaylist(trimmed);
    setNewName('');
    setCreating(false);
  };

  return (
    <aside
      className={`side-rail ${expanded ? 'expanded' : 'collapsed'}`}
      aria-label="Sidebar navigation"
    >
      <nav className="side-rail-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`side-rail-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(item.id)}
              title={item.label}
            >
              <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
              <span className="side-rail-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {expanded && (
        <>
          <div className="side-rail-divider" />

          <div className="side-rail-playlists">
            <button
              type="button"
              className="side-rail-new-btn"
              onClick={() => setCreating((v) => !v)}
              title="New playlist"
            >
              <Plus size={18} />
              <span className="side-rail-new-text">New playlist</span>
            </button>

            {creating && (
              <form className="side-rail-create-form" onSubmit={handleCreate}>
                <input
                  type="text"
                  placeholder="Playlist name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
                <button type="submit">Add</button>
              </form>
            )}

            <div className="side-rail-list">
              <button
                type="button"
                className="side-rail-pl-row"
                onClick={() => onSelect('liked')}
                title={`Liked music (${userStore.likedSongs.length})`}
              >
                <span className="side-rail-pl-title">Liked music</span>
                <span className="side-rail-pl-sub">
                  <Pin size={11} /> Auto playlist · {userStore.likedSongs.length}
                </span>
              </button>

              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  className="side-rail-pl-row"
                  onClick={() => onSelect('library')}
                  title={pl.name}
                >
                  <span className="side-rail-pl-title">{pl.name}</span>
                  <span className="side-rail-pl-sub">
                    Playlist · {pl.songs.length} songs
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

export default NavDrawer;
