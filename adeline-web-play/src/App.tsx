import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import AmbientBackground from './components/AmbientBackground';
import AuthScreen from './components/AuthScreen';
import { M3Loader } from './components/M3';
import { ProfileModal } from './components/Modals';
import NavDrawer, { type NavSection } from './components/NavDrawer';
import SyncingScreen from './components/SyncingScreen';
import HomeView from './views/HomeView';
import { completeEmailLinkSignIn, observeAuth } from './lib/firebase';
import type { MoodId } from './lib/musicApi';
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
  const [activeMood, setActiveMood] = useState<MoodId>('newbie');
  const [scrolled, setScrolled] = useState(false);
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
      } else if (localStorage.getItem(GUEST_KEY) !== '1') {
        localStorage.removeItem(SYNC_GATE_KEY);
        setSyncGateDone(false);
      }
      setAuthChecked(true);
      void hydrateUserStore(firebaseUser);
    });
  }, []);

  if (!authChecked && !syncGateDone) {
    return (
      <div className="auth-screen">
        <AmbientBackground />
        <div style={{ position: 'relative', zIndex: 2, display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
          <M3Loader size={48} color="#ffffff" />
        </div>
      </div>
    );
  }

  if (authChecked && !signedIn && !isGuest) {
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

  if (authChecked && (signedIn || isGuest) && !syncGateDone) {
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
    <div className={`app-shell ${scrolled ? 'is-scrolled' : ''}`}>
      <AmbientBackground moodKey={activeSection === 'home' ? activeMood : null} />

      <div className="app-body">
        <div className="left-rail-col">
          <div className="left-rail-brand">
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
          </div>
          <NavDrawer
            expanded
            active={activeSection}
            onSelect={(sec) => setActiveSection(sec)}
          />
        </div>

        <main
          className="main-pane"
          onScroll={(e) => {
            const next = e.currentTarget.scrollTop > 8;
            if (next !== scrolled) setScrolled(next);
          }}
        >
          <header className="topbar">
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
            </form>

            <div className="topbar-right">
              <button type="button" className="icon-btn" aria-label="AirPlay">
                <img src="/airplay.png" alt="" className="topbar-airplay-icon" />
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

          {activeSection === 'home' && (
            <HomeView
              onOpenAlbum={() => undefined}
              onOpenArtist={() => undefined}
              onAddToPlaylist={() => undefined}
              onMoodChange={(mood) => setActiveMood(mood)}
            />
          )}
        </main>
      </div>

      <ProfileModal
        open={profileOpen}
        signedIn={signedIn}
        onClose={() => setProfileOpen(false)}
        onLogout={() => {
          localStorage.removeItem(GUEST_KEY);
          localStorage.removeItem(SYNC_GATE_KEY);
          localStorage.removeItem('adeline_for_you_unlocked');
          setIsGuest(false);
          setSyncGateDone(false);
        }}
      />
    </div>
  );
}
