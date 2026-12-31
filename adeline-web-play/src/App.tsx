import { Search } from 'lucide-react';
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
            <Search size={20} color="rgba(255, 255, 255, 0.68)" />
            <input
              type="text"
              placeholder="What do you want to play?"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <span className="topbar-search-divider" aria-hidden="true" />
            <button
              type="button"
              className="topbar-search-browse"
              aria-label="Browse"
              onClick={() => setActiveSection('explore')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 7h14" />
                <path d="M3 11h18l-1.5 8.5a1.5 1.5 0 0 1-1.5 1.25H6a1.5 1.5 0 0 1-1.5-1.25L3 11Z" />
                <circle cx="12" cy="15.75" r="1.6" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </form>
        </div>

        <div className="topbar-right">
          <button type="button" className="icon-btn" aria-label="AirPlay">
            <img src="/airplay.jpg" alt="" className="topbar-airplay-icon" />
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
          expanded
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
