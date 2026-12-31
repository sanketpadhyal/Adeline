import { Cast, Menu, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import AmbientBackground from './components/AmbientBackground';
import AuthScreen from './components/AuthScreen';
import { ProfileModal } from './components/Modals';
import NavDrawer, { type NavSection } from './components/NavDrawer';
import SyncingScreen from './components/SyncingScreen';
import { completeEmailLinkSignIn, observeAuth } from './lib/firebase';
import { restorePlayback } from './lib/playerStore';
import { hydrateUserStore, useUserStore } from './lib/userStore';

const GUEST_KEY = 'adeline_web_guest';
const SYNC_GATE_KEY = 'adeline_sync_gate_done';

export default function App() {
  const userStore = useUserStore();

  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [syncGateDone, setSyncGateDone] = useState(() => localStorage.getItem(SYNC_GATE_KEY) === '1');
  const [isGuest, setIsGuest] = useState(() => localStorage.getItem(GUEST_KEY) === '1');
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [searchQuery, setSearchQuery] = useState('');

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

  return (
    <div className="app-shell">
      <AmbientBackground />

      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn"
            aria-label="Menu"
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            <Menu size={20} color="#ffffff" />
          </button>

          <div className="brand-lockup" style={{ cursor: 'pointer' }}>
            <img src="/icon.png" alt="Adeline" />
            <span>
              the <strong>adeline</strong>
              <sup
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  color: 'rgba(255, 255, 255, 0.65)',
                  marginLeft: 4,
                  verticalAlign: 'super',
                }}
              >
                WEBSITE
              </sup>
            </span>
          </div>

          <form
            className="topbar-search"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <Search size={18} color="rgba(255, 255, 255, 0.55)" />
            <input
              type="text"
              placeholder="Search songs, albums, artists, podcasts"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>
        </div>

        <div className="topbar-right">
          <button type="button" className="icon-btn" aria-label="Connect device">
            <Cast size={20} color="#ffffff" />
          </button>
          <button
            type="button"
            className="topbar-avatar-btn"
            aria-label="Profile"
            onClick={() => setProfileOpen(true)}
          >
            <img
              src={(signedIn && userStore.profile.photoURL) || '/guest-avatar.svg'}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = '/guest-avatar.svg';
              }}
            />
          </button>
        </div>
      </header>

      <div className="app-body">
        <NavDrawer
          expanded={drawerOpen}
          active={activeSection}
          onSelect={(sec) => setActiveSection(sec)}
        />
        <main className="main-pane" />
      </div>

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
