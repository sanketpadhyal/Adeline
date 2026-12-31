import { useEffect, useRef, useState } from 'react';
import AmbientBackground from './components/AmbientBackground';
import AuthScreen from './components/AuthScreen';
import CloudStatusButton from './components/CloudStatusButton';
import { ProfileModal } from './components/Modals';
import NavDrawer, { type NavSection } from './components/NavDrawer';
import PlayerBar from './components/PlayerBar';
import { NowPlayingSheet } from './components/PlayerDrawer';
import SearchDropdown from './components/SearchDropdown';
import SidePromoCard from './components/SidePromoCard';
import SyncingScreen from './components/SyncingScreen';
import HomeView from './views/HomeView';
import ListeningLibraryView from './views/ListeningLibraryView';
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
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as NavSection | null;
    if (tab && ['home', 'explore', 'library', 'liked', 'recent', 'downloads'].includes(tab)) {
      return tab;
    }
    return 'home';
  });
  const [activeMood, setActiveMood] = useState<MoodId>(() => {
    const params = new URLSearchParams(window.location.search);
    const mood = params.get('mood') as MoodId | null;
    if (mood) return mood;
    return (localStorage.getItem('adeline_selected_mood') as MoodId | null) || 'newbie';
  });
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const mainPaneRef = useRef<HTMLElement | null>(null);
  const scrollRafRef = useRef(0);
  const [searchQuery, setSearchQuery] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('q') || '';
  });

  useEffect(() => {
    if (!signedIn && !isGuest && !syncGateDone) return;
    const params = new URLSearchParams();
    params.set('tab', activeSection);
    if (activeSection === 'home') {
      params.set('mood', activeMood);
    }
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    params.set('mode', signedIn ? 'cloud' : 'guest');
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeSection, activeMood, searchQuery, signedIn, isGuest, syncGateDone]);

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

  if (!signedIn && !isGuest && !syncGateDone) {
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
    <div ref={appShellRef} className="app-shell">
      {activeSection !== 'liked' && activeSection !== 'recent' && (
        <AmbientBackground moodKey={activeSection === 'home' ? activeMood : null} />
      )}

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
                  WEB
                </sup>
              </span>
            </div>
          </div>
          <NavDrawer
            expanded
            active={activeSection}
            onSelect={(sec) => {
              setActiveSection(sec);
              mainPaneRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          <SidePromoCard />
        </div>

        <main
          ref={mainPaneRef}
          className="main-pane"
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            if (scrollRafRef.current) return;
            scrollRafRef.current = requestAnimationFrame(() => {
              scrollRafRef.current = 0;
              const shell = appShellRef.current;
              if (!shell) return;
              shell.classList.toggle('is-scrolled', top > 8);
              const h = Math.max(window.innerHeight, 760);
              const ty = -Math.min(h, Math.max(0, top)) * 0.45;
              const op = top <= 260 ? 1 - (top / 260) * 0.5 : Math.max(0, 0.5 - ((top - 260) / 300) * 0.5);
              shell.style.setProperty('--amb-y', `${ty.toFixed(1)}px`);
              shell.style.setProperty('--amb-o', op.toFixed(3));
            });
          }}
        >
          <header className="topbar">
            <SearchDropdown
              value={searchQuery}
              onChange={setSearchQuery}
              onSubmit={(q) => setSearchQuery(q)}
            />

            <div className="topbar-right" style={{ position: 'relative' }}>
              <SidePromoCard compact />
              <CloudStatusButton signedIn={signedIn} onProfile={() => setProfileOpen(true)} />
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

          <nav className="listening-mobile-nav" aria-label="Library navigation">
            {(['home', 'liked', 'recent'] as const).map(section => (
              <button type="button" key={section} aria-current={activeSection === section ? 'page' : undefined}
                onClick={() => {
                  setActiveSection(section);
                  mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
                }}>
                {section[0].toUpperCase() + section.slice(1)}
              </button>
            ))}
          </nav>
          {(activeSection === 'liked' || activeSection === 'recent') && (
            <ListeningLibraryView key={activeSection} section={activeSection} />
          )}
          {activeSection === 'home' && (
            <HomeView
              authReady={authChecked}
              onOpenAlbum={() => undefined}
              onOpenArtist={() => undefined}
              onAddToPlaylist={() => undefined}
              onMoodChange={(mood) => {
                setActiveMood(mood);
                mainPaneRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </main>
      </div>

      <PlayerBar />
      <NowPlayingSheet />

      <ProfileModal
        open={profileOpen}
        signedIn={signedIn}
        onClose={() => setProfileOpen(false)}
        onLogout={() => {
          localStorage.removeItem(GUEST_KEY);
          localStorage.removeItem(SYNC_GATE_KEY);
          localStorage.removeItem('adeline_for_you_unlocked');
          localStorage.removeItem('adeline_selected_mood');
          setIsGuest(false);
          setSyncGateDone(false);
        }}
      />
    </div>
  );
}
