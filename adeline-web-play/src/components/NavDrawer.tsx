import {
  IoTime,
  IoTimeOutline,
} from 'react-icons/io5';
import { Pin, ThumbsUp } from 'lucide-react';
import type { IconType } from 'react-icons';
import { usePlaylists } from '../lib/userStore';

export type NavSection = 'home' | 'explore' | 'library' | 'liked' | 'recent' | 'downloads';

type Props = {
  expanded: boolean;
  active: NavSection | null;
  onSelect: (section: NavSection) => void;
};

type NavItemConfig = {
  id: NavSection;
  label: string;
  activeIcon?: IconType;
  inactiveIcon?: IconType;
  activePng?: string;
  inactivePng?: string;
};

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'home',
    label: 'Home',
    activePng: '/nav-home-filled.png',
    inactivePng: '/nav-home-outline.png',
  },
  {
    id: 'explore',
    label: 'Cached',
    activePng: '/nav-cached-filled.png',
    inactivePng: '/nav-cached-outline.png',
  },
  { id: 'liked', label: 'Liked' },
  { id: 'recent', label: 'Recent', activeIcon: IoTime, inactiveIcon: IoTimeOutline },
];

export function NavDrawer({ expanded, active, onSelect }: Props) {
  const playlists = usePlaylists();

  return (
    <aside
      className={`side-rail ${expanded ? 'expanded' : 'collapsed'}`}
      aria-label="Sidebar navigation"
    >
      <nav className="side-rail-nav">
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.id;
          const Icon = isActive ? item.activeIcon : item.inactiveIcon;
          const pngSrc = isActive ? item.activePng : item.inactivePng;
          return (
            <button
              key={item.id}
              type="button"
              className={`side-rail-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(item.id)}
              title={item.label}
            >
              {pngSrc ? (
                <img
                  src={pngSrc}
                  alt=""
                  className={`side-rail-png-icon ${item.id === 'home' ? 'is-home' : ''}`}
                />
              ) : item.id === 'liked' ? (
                <ThumbsUp size={24} fill={isActive ? 'currentColor' : 'none'} />
              ) : Icon ? (
                <Icon size={24} />
              ) : null}
              <span className="side-rail-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {expanded && (
        <>
          <div className="side-rail-divider" />

          <div className="side-rail-playlists">
            <div className="side-rail-list">
              <button
                type="button"
                className="side-rail-pl-row"
                onClick={() => onSelect('downloads')}
                title="Downloads"
              >
                <span className="side-rail-pl-title">Downloads</span>
                <span className="side-rail-pl-sub">
                  <Pin size={11} /> Offline audio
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
