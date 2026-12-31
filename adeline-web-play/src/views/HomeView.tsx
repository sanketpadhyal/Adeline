import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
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
    setResolvedSrc(next);
    setAttempt(0);
    if (next && imgRef.current?.complete && imgRef.current.naturalWidth > 0 && imgRef.current.getAttribute('src') === next) {
      setLoaded(true);
    } else {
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

function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function HomeView({
  onOpenAlbum,
  onOpenArtist,
  onAddToPlaylist: _onAddToPlaylist,
  onMoodChange,
}: {
  onOpenAlbum: (album: StoredAlbum) => void;
  onOpenArtist: (name: string, browseId?: string) => void;
  onAddToPlaylist: (song: StoredSong) => void;
  onMoodChange?: (mood: MoodId) => void;
}) {
  const user = useUserStore();
  const [selectedMood, setSelectedMood] = useState<MoodId>('newbie');
  const [homeFeed, setHomeFeed] = useState<HomeFeedData | null>(null);
  const [moodData, setMoodData] = useState<{ songs: StoredSong[]; albums: StoredAlbum[] } | null>(null);
  const [moodSectionOrder, setMoodSectionOrder] = useState<string[]>(['more', 'picks', 'albums']);
  const [forYouSongs, setForYouSongs] = useState<StoredSong[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (selectedMood === 'newbie') {
      setMoodData(null);
      setHomeFeed(null);
      setLoading(true);
      void fetchHomeFeed()
        .then((data) => {
          if (active) setHomeFeed(data);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }
    setMoodData(null);
    setMoodSectionOrder(shuffleList(['more', 'picks', 'albums']));
    setLoading(true);
    const minDelay = new Promise<void>((resolve) => {
      setTimeout(resolve, 1500);
    });
    void Promise.all([fetchMoodFeed(selectedMood), minDelay])
      .then(([data]) => {
        if (!active) return;
        setMoodData({
          songs: shuffleList(data.songs),
          albums: shuffleList(data.albums),
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMood]);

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

  function CarouselSection({
    title,
    actionLabel,
    onAction,
    children,
  }: {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
    children: ReactNode;
  }) {
    const rowRef = useRef<HTMLDivElement | null>(null);
    return (
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">{title}</h2>
          <div className="carousel-arrows">
            {actionLabel && onAction && (
              <button type="button" className="section-pill-btn" onClick={onAction}>
                {actionLabel}
              </button>
            )}
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} left`}
              onClick={() => rowRef.current?.scrollBy({ left: -520, behavior: 'smooth' })}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} right`}
              onClick={() => rowRef.current?.scrollBy({ left: 520, behavior: 'smooth' })}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div ref={rowRef} className="carousel-row">
          {children}
        </div>
      </section>
    );
  }

  function QuickPicksGridSection({
    songs,
    title,
    headerLeft,
  }: {
    songs: StoredSong[];
    title: string;
    headerLeft?: ReactNode;
  }) {
    const gridRef = useRef<HTMLDivElement | null>(null);
    if (songs.length === 0) return null;
    return (
      <section className="section-block">
        <div className="section-header">
          {headerLeft ?? <h2 className="section-title">{title}</h2>}
          <div className="carousel-arrows">
            <button
              type="button"
              className="section-pill-btn"
              onClick={() => void playSong(songs[0], songs)}
            >
              Play all
            </button>
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} left`}
              onClick={() => gridRef.current?.scrollBy({ left: -520, behavior: 'smooth' })}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} right`}
              onClick={() => gridRef.current?.scrollBy({ left: 520, behavior: 'smooth' })}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div ref={gridRef} className="quick-picks-grid">
          {songs.map((song) => (
            <button
              key={song.id}
              type="button"
              className="quick-pick-row"
              onClick={() => void playSong(song, songs)}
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
            </button>
          ))}
        </div>
      </section>
    );
  }

  function renderAlbumGrid(albums: StoredAlbum[], title: string) {
    if (albums.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {albums.map((album) => (
          <div key={album.id} className="media-card carousel-card" onClick={() => onOpenAlbum(album)}>
            <div className="media-art-wrap">
              <ArtworkImg
                src={album.artworkUrl}
                alt={album.title}
                title={album.title}
                artist={album.artistName}
              />
              <button type="button" className="media-play-fab" aria-label={`Open ${album.title}`}>
                <Play size={18} fill="currentColor" />
              </button>
            </div>
            <div className="media-title">{album.title}</div>
            <div className="media-sub">
              {album.kindLabel ?? 'Album'} · {album.artistName}
            </div>
          </div>
        ))}
      </CarouselSection>
    );
  }

  function renderArtistGrid(artists: FeedArtist[], title: string) {
    if (artists.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {artists.map((artist) => (
          <div
            key={artist.id}
            className="media-card carousel-card"
            onClick={() => onOpenArtist(artist.name, artist.browseId)}
          >
            <div className="media-art-wrap round">
              <ArtworkImg
                src={artist.artworkUrl}
                alt={artist.name}
                title={artist.name}
                artist={artist.genre}
              />
            </div>
            <div className="media-title" style={{ textAlign: 'center' }}>
              {artist.name}
            </div>
            <div className="media-sub" style={{ textAlign: 'center' }}>
              {artist.genre}
            </div>
          </div>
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
              setSelectedMood(mood.id);
              onMoodChange?.(mood.id);
            }}
          >
            {mood.id === 'newbie' && user.forYouUnlocked && (
              <span
                className={`mood-for-you-icon ${selectedMood === 'newbie' ? 'selected' : ''}`}
                aria-hidden="true"
              />
            )}
            <span>{mood.id === 'newbie' && user.forYouUnlocked ? 'For You' : mood.label}</span>
          </button>
        ))}
      </div>

      {loading && (selectedMood === 'newbie' ? !homeFeed : true) ? (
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
            const half = Math.ceil(moodData.songs.length / 2);
            const firstHalf = moodData.songs.slice(0, half);
            const secondHalf = moodData.songs.slice(half);
            return moodSectionOrder.map((key) => {
              if (key === 'more') {
                return (
                  <QuickPicksGridSection
                    key={key}
                    songs={firstHalf.length > 0 ? firstHalf : moodData.songs}
                    title={`More ${label.toLowerCase()} music`}
                  />
                );
              }
              if (key === 'picks') {
                return (
                  <QuickPicksGridSection
                    key={key}
                    songs={secondHalf.length > 0 ? secondHalf : moodData.songs}
                    title={`${label} picks for you`}
                  />
                );
              }
              return <span key={key}>{renderAlbumGrid(moodData.albums, 'Featured albums')}</span>;
            });
          })()}
        </div>
      ) : (
        <div className="home-content-enter">
          {user.forYouUnlocked && listenAgainSongs.length > 0 && (
            <QuickPicksGridSection
              songs={listenAgainSongs}
              title="Listen again"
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
              <QuickPicksGridSection songs={homeFeed.trendingSongs} title="Trending Songs" />
              {renderAlbumGrid(homeFeed.popularAlbums, 'Popular albums and singles')}
              <QuickPicksGridSection songs={homeFeed.quickPicks} title="Quick picks" />
              {renderArtistGrid(homeFeed.topArtists, 'Featured artists')}
              {renderAlbumGrid(homeFeed.freshAlbums, 'Fresh Releases')}
            </>
          )}
        </div>
      )}
    </div>
  );
}
