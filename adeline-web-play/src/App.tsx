import { Clock, Heart, Home, Library, Menu, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoredAlbum, StoredSong, WebPlaylist } from '@shared/types';
import AmbientBackground from './components/AmbientBackground';
import AuthScreen from './components/AuthScreen';
import { PlaylistPickerModal, ProfileModal } from './components/Modals';
import PlayerBar from './components/PlayerBar';
import { DesktopDrawer, NowPlayingSheet } from './components/PlayerDrawer';
import SyncingScreen from './components/SyncingScreen';
import { completeEmailLinkSignIn, observeAuth } from './lib/firebase';
import type { MoodId } from './lib/musicApi';
import { restorePlayback } from './lib/playerStore';
import { hydrateUserStore, usePlaylists, useUserStore } from './lib/userStore';
import { AlbumDetailView, ArtistDetailView, PlaylistDetailView } from './views/DetailViews';
import HomeView from './views/HomeView';
import LibraryView, { type LibraryTab } from './views/LibraryView';
import SearchView from './views/SearchView';

const GUEST_KEY = 'adeline_web_guest';
const SYNC_GATE_KEY = 'adeline_sync_gate_done';

type RouteState =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'library'; tab: LibraryTab }
  | { kind: 'album'; album: StoredAlbum }
  | { kind: 'artist'; name: string; browseId?: string }
  | { kind: 'playlist'; id: string };

export default function App() {
  const userStore = useUserStore();
  const playlists = usePlaylists();

  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [syncGateDone, setSyncGateDone] = useState(() => localStorage.getItem(SYNC_GATE_KEY) === '1');
  const [isGuest, setIsGuest] = useState(() => localStorage.getItem(GUEST_KEY) === '1');
  const [routeStack, setRouteStack] = useState<RouteState[]>([{ kind: 'home' }]);
  const [playlistPickerSong, setPlaylistPickerSong] = useState<StoredSong | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');
  const [activeMood, setActiveMood] = useState<MoodId>('newbie');

  const currentRoute = routeStack[routeStack.length - 1] ?? { kind: 'home' };

  useEffect(() => {
    void completeEmailLinkSignIn().catch(() => undefined);
    void restorePlayback();
    return observeAuth((firebaseUser) => {
      const nextSignedIn = firebaseUser !== null;
      setSignedIn(nextSignedIn);
      if (nextSignedIn) {
        setIsGuest(false);
        localStorage.removeItem(GUEST_KEY);
      } else {
        localStorage.removeItem(SYNC_GATE_KEY);
        setSyncGateDone(false);
      }
      setAuthChecked(true);
      void hydrateUserStore(firebaseUser);
    });
  }, []);

  if (!authChecked) {
    return <div className="auth-screen" />;
  }

  if (!signedIn && !isGuest) {
    return (
      <AuthScreen
        onGuest={() => {
          localStorage.setItem(GUEST_KEY, '1');
          setIsGuest(true);
          void hydrateUserStore(null);
        }}
      />
    );
  }

  if ((signedIn || isGuest) && !syncGateDone) {
    return (
      <SyncingScreen
        photoURL={signedIn ? userStore.profile.photoURL : null}
        name={signedIn ? userStore.profile.name : null}
        isGuest={isGuest && !signedIn}
        onDone={() => {
          localStorage.setItem(SYNC_GATE_KEY, '1');
          setSyncGateDone(true);
        }}
      />
    );
  }

  function navigateRoot(next: RouteState) {
    setRouteStack([next]);
  }

  function pushRoute(next: RouteState) {
    setRouteStack((prev) => [...prev, next]);
  }

  function popRoute() {
    setRouteStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ kind: 'home' }]));
  }

  const activeNav =
    currentRoute.kind === 'home'
      ? 'home'
      : currentRoute.kind === 'search'
        ? 'search'
        : currentRoute.kind === 'library'
          ? currentRoute.tab
          : 'library';

  return (
    <div className="app-shell">
      <AmbientBackground moodKey={currentRoute.kind === 'home' ? activeMood : null} />

      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle navigation"
            onClick={() => setSidebarExpanded((prev) => !prev)}
          >
            <Menu size={20} />
          </button>
          <div
            className="brand-lockup"
            style={{ cursor: 'pointer' }}
            onClick={() => navigateRoot({ kind: 'home' })}
          >
            <img src="/icon.png" alt="Adeline" />
            <span>
              the <strong>adeline</strong>
            </span>
          </div>

          <form
            className="topbar-search"
            onSubmit={(e) => {
              e.preventDefault();
              navigateRoot({ kind: 'search' });
            }}
          >
            <Search size={17} color="var(--muted)" />
            <input
              type="text"
              placeholder="Search songs, albums, artists..."
              value={headerQuery}
              onFocus={() => {
                if (currentRoute.kind !== 'search') navigateRoot({ kind: 'search' });
              }}
              onChange={(e) => {
                setHeaderQuery(e.target.value);
                if (currentRoute.kind !== 'search') navigateRoot({ kind: 'search' });
              }}
            />
          </form>
        </div>

        <button type="button" className="user-pill" onClick={() => setProfileOpen(true)}>
          <img
            src={userStore.profile.photoURL || '/icon.png'}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/icon.png';
            }}
            className="user-avatar"
          />
          <span>{signedIn ? userStore.profile.name?.split(' ')[0] || 'Account' : 'Guest'}</span>
          {signedIn && (
            <span
              className={`sync-dot ${
                userStore.syncStatus === 'pending' || userStore.syncStatus === 'syncing'
                  ? 'pending'
                  : userStore.syncStatus === 'failed'
                    ? 'failed'
                    : ''
              }`}
            />
          )}
        </button>
      </header>

      <div className="app-body">
        <aside className={`sidebar ${sidebarExpanded ? 'expanded' : 'compact'}`}>
          <nav className="sidebar-nav">
            <button
              type="button"
              className={`nav-btn ${activeNav === 'home' ? 'active' : ''}`}
              onClick={() => navigateRoot({ kind: 'home' })}
            >
              <Home size={20} />
              <span>Home</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeNav === 'search' ? 'active' : ''}`}
              onClick={() => navigateRoot({ kind: 'search' })}
            >
              <Search size={20} />
              <span>Explore</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeNav === 'favourites' ? 'active' : ''}`}
              onClick={() => navigateRoot({ kind: 'library', tab: 'favourites' })}
            >
              <Heart size={20} />
              <span>Liked</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeNav === 'recent' ? 'active' : ''}`}
              onClick={() => navigateRoot({ kind: 'library', tab: 'recent' })}
            >
              <Clock size={20} />
              <span>Recent</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeNav === 'playlists' ? 'active' : ''}`}
              onClick={() => navigateRoot({ kind: 'library', tab: 'playlists' })}
            >
              <Library size={20} />
              <span>Library</span>
            </button>
          </nav>

          {sidebarExpanded && playlists.length > 0 && (
            <>
              <div className="sidebar-section-title">Playlists</div>
              <div className="sidebar-playlists">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    className={`nav-btn ${currentRoute.kind === 'playlist' && currentRoute.id === pl.id ? 'active' : ''}`}
                    onClick={() => pushRoute({ kind: 'playlist', id: pl.id })}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {pl.name}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>

        <div className="main-pane">
          <main className="scroll-content">
            {currentRoute.kind === 'home' && (
              <HomeView
                onOpenAlbum={(album) => pushRoute({ kind: 'album', album })}
                onOpenArtist={(name, browseId) => pushRoute({ kind: 'artist', name, browseId })}
                onAddToPlaylist={(song) => setPlaylistPickerSong(song)}
                onMoodChange={(mood) => setActiveMood(mood)}
              />
            )}

            {currentRoute.kind === 'search' && (
              <SearchView
                onOpenAlbum={(album) => pushRoute({ kind: 'album', album })}
                onOpenArtist={(name, browseId) => pushRoute({ kind: 'artist', name, browseId })}
                onAddToPlaylist={(song) => setPlaylistPickerSong(song)}
              />
            )}

            {currentRoute.kind === 'library' && (
              <LibraryView
                key={currentRoute.tab}
                initialTab={currentRoute.tab}
                onOpenAlbum={(album) => pushRoute({ kind: 'album', album })}
                onOpenArtist={(name) => pushRoute({ kind: 'artist', name })}
                onOpenPlaylist={(pl: WebPlaylist) => pushRoute({ kind: 'playlist', id: pl.id })}
                onAddToPlaylist={(song) => setPlaylistPickerSong(song)}
              />
            )}

            {currentRoute.kind === 'album' && (
              <AlbumDetailView
                album={currentRoute.album}
                onBack={popRoute}
                onOpenArtist={(name) => pushRoute({ kind: 'artist', name })}
                onAddToPlaylist={(song) => setPlaylistPickerSong(song)}
              />
            )}

            {currentRoute.kind === 'artist' && (
              <ArtistDetailView
                artistName={currentRoute.name}
                browseId={currentRoute.browseId}
                onBack={popRoute}
                onOpenAlbum={(album) => pushRoute({ kind: 'album', album })}
                onAddToPlaylist={(song) => setPlaylistPickerSong(song)}
              />
            )}

            {currentRoute.kind === 'playlist' && (
              <PlaylistDetailView
                playlistId={currentRoute.id}
                onBack={popRoute}
                onOpenArtist={(name) => pushRoute({ kind: 'artist', name })}
              />
            )}
          </main>
        </div>

        <DesktopDrawer />
      </div>

      <PlayerBar />

      <nav className="mobile-nav">
        <button
          type="button"
          className={`mobile-nav-btn ${activeNav === 'home' ? 'active' : ''}`}
          onClick={() => navigateRoot({ kind: 'home' })}
        >
          <Home size={20} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeNav === 'search' ? 'active' : ''}`}
          onClick={() => navigateRoot({ kind: 'search' })}
        >
          <Search size={20} />
          <span>Search</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeNav === 'favourites' ? 'active' : ''}`}
          onClick={() => navigateRoot({ kind: 'library', tab: 'favourites' })}
        >
          <Heart size={20} />
          <span>Favourites</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeNav === 'playlists' || activeNav === 'recent' ? 'active' : ''}`}
          onClick={() => navigateRoot({ kind: 'library', tab: 'playlists' })}
        >
          <Library size={20} />
          <span>Library</span>
        </button>
      </nav>

      <NowPlayingSheet onOpenArtist={(name) => pushRoute({ kind: 'artist', name })} />
      <PlaylistPickerModal song={playlistPickerSong} onClose={() => setPlaylistPickerSong(null)} />
      <ProfileModal
        open={profileOpen}
        signedIn={signedIn}
        onClose={() => setProfileOpen(false)}
        onLogout={() => {
          localStorage.removeItem(GUEST_KEY);
          localStorage.removeItem(SYNC_GATE_KEY);
          setIsGuest(false);
          setSyncGateDone(false);
        }}
      />
    </div>
  );
}
