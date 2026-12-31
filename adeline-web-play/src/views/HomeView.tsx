import { MoreVertical, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StoredAlbum, StoredSong } from '@shared/types';
import {
  fetchHomeFeed,
  fetchMoodFeed,
  MOOD_LIST,
  searchMusic,
  type FeedArtist,
  type HomeFeedData,
  type MoodId,
} from '../lib/musicApi';
import { playSong } from '../lib/playerStore';
import { useUserStore } from '../lib/userStore';
import { M3CardGridSkeleton, M3Loader, M3TrackListSkeleton } from '../components/M3';
import SongContextMenu, { type ContextMenuState } from '../components/SongContextMenu';

function ArtworkImg({
  src,
  alt,
  title,
  artist,
  videoId,
}: {
  src?: string | null;
  alt: string;
  title?: string;
  artist?: string;
  videoId?: string | null;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState(src || '');
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const next = src || '';
    if (next === resolvedSrc && loaded) return;
    setResolvedSrc(next);
    setAttempt(0);
    if (next && imgRef.current?.complete && imgRef.current.naturalWidth > 0 && imgRef.current.getAttribute('src') === next) {
      setLoaded(true);
    } else if (!next) {
      setLoaded(false);
    }
  }, [src, title, artist, videoId]);

  useEffect(() => {
    if (!resolvedSrc) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [resolvedSrc]);

  useEffect(() => {
    if (resolvedSrc) return;
    let active = true;
    const vid = videoId || undefined;
    if (vid && attempt === 0) {
      setAttempt(1);
      setResolvedSrc(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
      return;
    }
    const q = `${title ?? alt} ${artist ?? ''}`.trim();
    if (!q) return;
    void fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=3`)
      .then((r) => r.json())
      .then((data: { results?: { artworkUrl100?: string }[] }) => {
        if (!active) return;
        const art = data.results?.find((item) => item.artworkUrl100)?.artworkUrl100;
        if (art) {
          setResolvedSrc(art.replace('100x100bb', '400x400bb'));
          return;
        }
        return searchMusic(q).then((res) => {
          if (!active) return;
          const found = res.songs.find((s) => s.artworkUrl)?.artworkUrl;
          if (found) setResolvedSrc(found);
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [resolvedSrc, attempt, title, artist, alt, videoId]);

  const handleError = () => {
    if (attempt === 0 && videoId) {
      setAttempt(1);
      setResolvedSrc(`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`);
      return;
    }
    if (attempt <= 1) {
      setAttempt(2);
      setResolvedSrc('');
      return;
    }
    if (attempt === 2 && videoId) {
      setAttempt(3);
      setResolvedSrc(`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`);
    }
  };

  if (!resolvedSrc) return null;

  return (
    <img
      ref={imgRef}
      src={resolvedSrc}
      alt={alt}
      loading="eager"
      referrerPolicy="no-referrer"
      className={`artwork-img ${loaded ? 'loaded' : ''}`}
      onLoad={() => setLoaded(true)}
      onError={handleError}
    />
  );
}

const FOR_YOU_CACHE_KEY = 'adeline_for_you_unlocked';
const MOOD_CACHE_KEY = 'adeline_selected_mood';

function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function CarouselSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="section-block">
      <div className="section-header">
        <h2 className="section-title">{title}</h2>
      </div>
      <div className="carousel-row">
        {children}
      </div>
    </section>
  );
}

function QuickPicksGridSection({
  songs,
  title,
  headerLeft,
  onMore,
}: {
  songs: StoredSong[];
  title: string;
  headerLeft?: ReactNode;
  onMore: (song: StoredSong, rect: DOMRect) => void;
}) {
  if (songs.length === 0) return null;
  return (
    <section className="section-block">
      <div className="section-header">
        {headerLeft ?? <h2 className="section-title">{title}</h2>}
      </div>
      <div className="quick-picks-grid">
        {songs.map((song) => (
          <div
            key={song.id}
            role="button"
            tabIndex={0}
            className="quick-pick-row"
            onClick={() => void playSong(song, songs)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void playSong(song, songs);
              }
            }}
          >
            <span className="quick-pick-art">
              <ArtworkImg
                src={song.artworkUrl}
                alt={song.title}
                title={song.title}
                artist={song.artistName}
                videoId={song.videoId || song.id}
              />
              <span className="quick-pick-play">
                <Play size={16} fill="currentColor" />
              </span>
            </span>
            <span className="quick-pick-meta">
              <span className="quick-pick-title">{song.title}</span>
              <span className="quick-pick-sub">{song.artistName}</span>
            </span>
            <button
              type="button"
              className="quick-pick-more"
              aria-label={`More options for ${song.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onMore(song, e.currentTarget.getBoundingClientRect());
              }}
            >
              <MoreVertical size={18} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomeView({
  authReady = true,
  onOpenAlbum,
  onOpenArtist,
  onAddToPlaylist: _onAddToPlaylist,
  onMoodChange,
}: {
  authReady?: boolean;
  onOpenAlbum: (album: StoredAlbum) => void;
  onOpenArtist: (name: string, browseId?: string) => void;
  onAddToPlaylist: (song: StoredSong) => void;
  onMoodChange?: (mood: MoodId) => void;
}) {
  const user = useUserStore();
  const [cachedForYou, setCachedForYou] = useState(
    () => localStorage.getItem(FOR_YOU_CACHE_KEY) === '1'
  );
  const isForYouUser = user.forYouUnlocked || cachedForYou;

  useEffect(() => {
    if (user.forYouUnlocked && !cachedForYou) {
      localStorage.setItem(FOR_YOU_CACHE_KEY, '1');
      setCachedForYou(true);
    }
  }, [user.forYouUnlocked, cachedForYou]);

  const [selectedMood, setSelectedMood] = useState<MoodId>(() => {
    const urlMood = new URLSearchParams(window.location.search).get('mood') as MoodId | null;
    if (urlMood && MOOD_LIST.some((m) => m.id === urlMood)) return urlMood;
    const saved = localStorage.getItem(MOOD_CACHE_KEY) as MoodId | null;
    if (saved && MOOD_LIST.some((m) => m.id === saved)) return saved;
    return 'newbie';
  });
  const [homeFeed, setHomeFeed] = useState<HomeFeedData | null>(null);
  const [moodFeed, setMoodFeed] = useState<{ mood: MoodId; songs: StoredSong[]; albums: StoredAlbum[] } | null>(null);
  const [failedMood, setFailedMood] = useState<MoodId | null>(null);
  const [retry, setRetry] = useState(0);
  const moodData = moodFeed?.mood === selectedMood ? moodFeed : null;
  const [moodSectionOrder, setMoodSectionOrder] = useState<string[]>(['more', 'picks', 'albums']);
  const [forYouSongs, setForYouSongs] = useState<StoredSong[]>([]);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);


  const openCtxMenu = (song: StoredSong, rect: DOMRect) => {
    setCtxMenu({ song, x: rect.right - 202, y: rect.bottom + 6 });
  };

  useEffect(() => {
    let active = true;
    if (selectedMood === 'newbie') {
      void fetchHomeFeed().then(data => {
        if (active) setHomeFeed(data);
      }).catch(() => {
        if (active) setFailedMood(selectedMood);
      });
    } else {
      void fetchMoodFeed(selectedMood).then(data => {
        if (!active) return;
        setMoodSectionOrder(shuffleList(['more', 'picks', 'anthems', 'albums']));
        setMoodFeed({ mood: selectedMood, songs: shuffleList(data.songs), albums: shuffleList(data.albums) });
      }).catch(() => {
        if (active) setFailedMood(selectedMood);
      });
    }
    return () => { active = false; };
  }, [selectedMood, retry]);

  useEffect(() => {
    if (!user.forYouUnlocked) return;
    const seedSong = user.likedSongs.find((s) => s.liked) ?? user.playedSongsHistory[0];
    if (!seedSong) return;
    let active = true;
    void searchMusic(`${seedSong.artistName} mix`).then((res) => {
      if (active && res.songs.length > 0) {
        setForYouSongs(res.songs.slice(0, 10));
      }
    });
    return () => {
      active = false;
    };
  }, [user.forYouUnlocked, user.playedSongsHistory.length]);

  function renderAlbumGrid(albums: StoredAlbum[], title: string) {
    if (albums.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {albums.map((album) => (
          <button type="button" key={album.id} className="media-card carousel-card home-detail-card" onClick={() => onOpenAlbum(album)}>
            <span className="media-art-wrap">
              <ArtworkImg
                src={album.artworkUrl}
                alt={album.title}
                title={album.title}
                artist={album.artistName}
              />
              <span className="media-play-fab" aria-hidden="true">
                <Play size={18} fill="currentColor" />
              </span>
            </span>
            <span className="media-title">{album.title}</span>
            <span className="media-sub">
              {album.kindLabel ?? 'Album'} · {album.artistName}
            </span>
          </button>
        ))}
      </CarouselSection>
    );
  }

  function renderArtistGrid(artists: FeedArtist[], title: string) {
    if (artists.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {artists.map((artist) => (
          <button
            type="button"
            key={artist.id}
            className="media-card carousel-card home-detail-card"
            onClick={() => onOpenArtist(artist.name, artist.browseId)}
          >
            <span className="media-art-wrap round">
              <ArtworkImg
                src={artist.artworkUrl}
                alt={artist.name}
                title={artist.name}
                artist={artist.genre}
              />
            </span>
            <span className="media-title" style={{ textAlign: 'center' }}>
              {artist.name}
            </span>
            <span className="media-sub" style={{ textAlign: 'center' }}>
              {artist.genre}
            </span>
          </button>
        ))}
      </CarouselSection>
    );
  }

  const listenAgainSongs =
    user.playedSongsHistory.length > 0 ? user.playedSongsHistory.slice(0, 12) : forYouSongs;

  return (
    <div>
      <div className="mood-bar">
        {MOOD_LIST.map((mood) => (
          <button
            key={mood.id}
            type="button"
            className={`mood-chip ${selectedMood === mood.id ? 'active' : ''}`}
            onClick={() => {
              if (mood.id === selectedMood) return;
              onMoodChange?.(mood.id);
              localStorage.setItem(MOOD_CACHE_KEY, mood.id);
              setFailedMood(null);
              setSelectedMood(mood.id);
            }}
          >
            {mood.id === 'newbie' && isForYouUser && (
              <span
                className={`mood-for-you-icon ${selectedMood === 'newbie' ? 'selected' : ''}`}
                aria-hidden="true"
              />
            )}
            <span>{mood.id === 'newbie' && isForYouUser ? 'For You' : mood.label}</span>
          </button>
        ))}
      </div>

      {failedMood === selectedMood ? (
        <div className="empty-state">
          <p>This mix couldn’t load.</p>
          <button type="button" className="pill-tab" onClick={() => {
            setFailedMood(null);
            setRetry(value => value + 1);
          }}>Try again</button>
        </div>
      ) : (!authReady || (selectedMood === 'newbie' ? !homeFeed : !moodData)) ? (
        <div className="home-loading-wrap">
          <div className="home-loading-indicator">
            <M3Loader size={44} color="#ffffff" />
          </div>
          <M3TrackListSkeleton count={6} />
          <M3CardGridSkeleton count={6} />
        </div>
      ) : selectedMood !== 'newbie' && moodData ? (
        <div className="home-content-enter">
          {(() => {
            const label = MOOD_LIST.find((m) => m.id === selectedMood)?.label ?? '';
            const third = Math.max(1, Math.ceil(moodData.songs.length / 3));
            const first = moodData.songs.slice(0, third);
            const second = moodData.songs.slice(third, third * 2);
            const last = moodData.songs.slice(third * 2);
            return moodSectionOrder.map((key) => {
              if (key === 'more') {
                return (
                  <QuickPicksGridSection
                    key={key}
                    songs={first.length > 0 ? first : moodData.songs}
                    title={`More ${label.toLowerCase()} music`}
                    onMore={openCtxMenu}
                  />
                );
              }
              if (key === 'picks') {
                return (
                  <QuickPicksGridSection
                    key={key}
                    songs={second.length > 0 ? second : moodData.songs}
                    title={`${label} picks for you`}
                    onMore={openCtxMenu}
                  />
                );
              }
              if (key === 'anthems') {
                return (
                  <QuickPicksGridSection
                    key={key}
                    songs={last.length > 0 ? last : moodData.songs}
                    title={`${label} anthems`}
                    onMore={openCtxMenu}
                  />
                );
              }
              return <span key={key}>{renderAlbumGrid(moodData.albums, 'Featured albums')}</span>;
            });
          })()}
        </div>
      ) : (
        <div className="home-content-enter">
          {isForYouUser && listenAgainSongs.length > 0 && (
            <QuickPicksGridSection
              songs={listenAgainSongs}
              title="Listen again"
              onMore={openCtxMenu}
              headerLeft={
                <div className="listen-again-head">
                  <img
                    src={user.profile.photoURL || '/guest-avatar.svg'}
                    alt=""
                    className="listen-again-avatar"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/guest-avatar.svg';
                    }}
                  />
                  <div>
                    <div className="listen-again-kicker">
                      {(user.profile.name || 'YOU').toUpperCase()}
                    </div>
                    <h2 className="section-title">Listen again</h2>
                  </div>
                </div>
              }
            />
          )}

          {homeFeed && (
            <>
              <QuickPicksGridSection songs={homeFeed.trendingSongs} title="Trending Songs" onMore={openCtxMenu} />
              {renderAlbumGrid(homeFeed.popularAlbums, 'Popular albums and singles')}
              <QuickPicksGridSection songs={homeFeed.quickPicks} title="Quick picks" onMore={openCtxMenu} />
              {renderArtistGrid(homeFeed.topArtists, 'Featured artists')}
              <QuickPicksGridSection songs={homeFeed.classics} title="Global top hits" onMore={openCtxMenu} />
              {renderAlbumGrid(homeFeed.freshAlbums, 'Fresh Releases')}
            </>
          )}
        </div>
      )}
      <SongContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />
    </div>
  );
}
