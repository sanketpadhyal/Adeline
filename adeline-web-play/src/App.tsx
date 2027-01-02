import type { StoredAlbum } from '@shared/types';
import { useEffect, useRef, useState } from 'react';
import AmbientBackground from './components/AmbientBackground';
import AuthScreen from './components/AuthScreen';
import CloudStatusButton from './components/CloudStatusButton';
import { ProfileModal } from './components/Modals';
import NavDrawer, { type NavSection } from './components/NavDrawer';
import PlayerBar from './components/PlayerBar';
import ProjectLinks from './components/ProjectLinks';
import RunLocalButton from './components/RunLocalButton';
import RunLocalLanding from './components/RunLocalLanding';
import { NowPlayingSheet } from './components/PlayerDrawer';
import SearchDropdown from './components/SearchDropdown';
import SidePromoCard from './components/SidePromoCard';
import SyncingScreen from './components/SyncingScreen';
import HomeView from './views/HomeView';
import SearchView from './views/SearchView';
import { AlbumDetailView, ArtistDetailView } from './views/DetailViews';
import OfflineLibraryView from './views/OfflineLibraryView';
import ListeningLibraryView from './views/ListeningLibraryView';
import { completeEmailLinkSignIn, observeAuth } from './lib/firebase';
import type { MoodId } from './lib/musicApi';
import { restorePlayback } from './lib/playerStore';
import { hydrateUserStore, useUserStore } from './lib/userStore';

const GUEST_KEY = 'adeline_web_guest';
const SYNC_GATE_KEY = 'adeline_sync_gate_done';
type Section = NavSection | 'search';
type Detail = { kind: 'album'; album: StoredAlbum } | { kind: 'artist'; name: string; browseId?: string };

function readSection(params: URLSearchParams): Section {
  const tab = params.get('tab') as Section | null;
  if (tab === 'search') return params.get('q')?.trim() ? 'search' : 'home';
  if (tab && ['home', 'explore', 'library', 'liked', 'recent', 'downloads'].includes(tab)) return tab;
  return params.get('q')?.trim() ? 'search' : 'home';
}

export default function App() {
  const launcherOnly = window.location.hostname === 'web.adeline.sanketpadhyal.site';
  return launcherOnly ? <RunLocalLanding /> : <MusicApp />;
}

function MusicApp() {
  const userStore = useUserStore();

  useEffect(() => {
    if (!['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)) return;
    const ping = () => {
      void fetch('/api/local-session', { method: 'POST', keepalive: true }).catch(() => undefined);
    };
    ping();
    const interval = window.setInterval(ping, 15_000);
    return () => window.clearInterval(interval);
  }, []);

  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [syncGateDone, setSyncGateDone] = useState(() => localStorage.getItem(SYNC_GATE_KEY) === '1');
  const [isGuest, setIsGuest] = useState(() => localStorage.getItem(GUEST_KEY) === '1');
  const [profileOpen, setProfileOpen] = useState(false);
  const [details, setDetails] = useState<Detail[]>([]);
  const detail = details.at(-1);
  const [activeSection, setActiveSection] = useState<Section>(() => readSection(new URLSearchParams(location.search)));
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

  const [submittedQuery, setSubmittedQuery] = useState(searchQuery.trim());

  function openAlbum(album: StoredAlbum) {
    setDetails(stack => [...stack, { kind: 'album', album }]);
    mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openArtist(name: string, browseId?: string) {
    setDetails(stack => [...stack, { kind: 'artist', name, browseId }]);
    mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }

  function closeDetail() {
    setDetails(stack => stack.slice(0, -1));
  }

  function submitSearch(query: string) {
    const clean = query.trim();
    if (!clean) return;
    const params = new URLSearchParams({ tab: 'search', q: clean, mode: signedIn ? 'cloud' : 'guest' });
    const url = `${location.pathname}?${params}`;
    if (location.pathname + location.search !== url) history.pushState(null, '', url);
    setDetails([]);
    setSearchQuery(clean);
    setSubmittedQuery(clean);
    setActiveSection('search');
    mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }

  useEffect(() => {
    function restoreLocation() {
      const params = new URLSearchParams(location.search);
      const query = params.get('q')?.trim() ?? '';
      setDetails([]);
      setActiveSection(readSection(params));
      setSearchQuery(query);
      setSubmittedQuery(query);
      const mood = params.get('mood') as MoodId | null;
      if (mood) setActiveMood(mood);
    }
    window.addEventListener('popstate', restoreLocation);
    return () => window.removeEventListener('popstate', restoreLocation);
  }, []);

  useEffect(() => {
    if (!signedIn && !isGuest && !syncGateDone) return;
    const params = new URLSearchParams();
    params.set('tab', activeSection);
    if (activeSection === 'home') {
      params.set('mood', activeMood);
    }
    if (activeSection === 'search' && submittedQuery) {
      params.set('q', submittedQuery);
    }
    params.set('mode', signedIn ? 'cloud' : 'guest');
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeSection, activeMood, submittedQuery, signedIn, isGuest, syncGateDone]);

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
            <button type="button" className="brand-lockup" aria-label="Adeline Home" onClick={() => {
              if (activeSection !== 'home') {
                const params = new URLSearchParams({ tab: 'home', mood: activeMood, mode: signedIn ? 'cloud' : 'guest' });
                history.pushState(null, '', `${location.pathname}?${params}`);
              }
              setDetails([]);
              setActiveSection('home');
              setSearchQuery('');
              setSubmittedQuery('');
              mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
            }}>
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
            </button>
          </div>
          <NavDrawer
            expanded
            active={activeSection === 'search' ? null : activeSection}
            onSelect={(sec) => {
              setDetails([]);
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
            const pane = e.currentTarget;
            if (scrollRafRef.current) return;
            scrollRafRef.current = requestAnimationFrame(() => {
              scrollRafRef.current = 0;
              const shell = appShellRef.current;
              if (!shell) return;
              const top = pane.scrollTop;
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
              onSubmit={submitSearch}
              onOpenArtist={openArtist}
            />

            <div className="topbar-right" style={{ position: 'relative' }}>
              <SidePromoCard compact />
              <ProjectLinks />
              <RunLocalButton />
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
            {(['home', 'liked', 'recent', 'downloads'] as const).map(section => (
              <button type="button" key={section} aria-current={activeSection === section ? 'page' : undefined}
                onClick={() => {
                  setDetails([]);
                  setActiveSection(section);
                  mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
                }}>
                {section[0].toUpperCase() + section.slice(1)}
              </button>
            ))}
          </nav>
          {detail && (
            <div className="listening-library">
              {detail.kind === 'album' ? (
                <AlbumDetailView key={detail.album.id} album={detail.album} onBack={closeDetail} onOpenArtist={openArtist} />
              ) : (
                <ArtistDetailView key={detail.browseId ?? detail.name} artistName={detail.name} browseId={detail.browseId}
                  onBack={closeDetail} onOpenAlbum={openAlbum} />
              )}
            </div>
          )}
          <div hidden={!!detail}>
            {(activeSection === 'liked' || activeSection === 'recent') && (
              <ListeningLibraryView key={activeSection} section={activeSection} onOpenAlbum={openAlbum} onOpenArtist={openArtist} />
            )}
            {activeSection === 'search' && <SearchView key={submittedQuery} query={submittedQuery} onOpenAlbum={openAlbum} onOpenArtist={openArtist} />}
            {activeSection === 'home' && (
              <HomeView
                authReady={authChecked}
                onOpenAlbum={openAlbum}
                onOpenArtist={openArtist}
                onAddToPlaylist={() => undefined}
                onMoodChange={(mood) => {
                  setActiveMood(mood);
                  mainPaneRef.current?.scrollTo({ top: 0, behavior: 'instant' });
                }}
              />
            )}
            {(activeSection === 'downloads' || activeSection === 'explore') && (
              <OfflineLibraryView key={activeSection} cached={activeSection === 'explore'} />
            )}
          </div>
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
