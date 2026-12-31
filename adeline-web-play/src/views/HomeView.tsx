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
import { M3CardGridSkeleton, M3Loader } from '../components/M3';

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
  const [forYouSongs, setForYouSongs] = useState<StoredSong[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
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
  }, []);

  useEffect(() => {
    if (selectedMood === 'newbie') {
      setMoodData(null);
      return;
    }
    let active = true;
    setMoodData(null);
    setLoading(true);
    void fetchMoodFeed(selectedMood)
      .then((data) => {
        if (active) setMoodData(data);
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

  function QuickPicksGridSection({ songs, title }: { songs: StoredSong[]; title: string }) {
    const gridRef = useRef<HTMLDivElement | null>(null);
    if (songs.length === 0) return null;
    return (
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">{title}</h2>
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
                <img src={song.artworkUrl || '/icon.png'} alt={song.title} loading="lazy" />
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

  function renderSongGrid(songs: StoredSong[], title: string) {
    if (songs.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {songs.map((song) => (
          <div key={song.id} className="media-card carousel-card" onClick={() => void playSong(song, songs)}>
            <div className="media-art-wrap">
              <img src={song.artworkUrl || '/icon.png'} alt={song.title} loading="lazy" />
              <button
                type="button"
                className="media-play-fab"
                aria-label={`Play ${song.title}`}
              >
                <Play size={18} fill="currentColor" />
              </button>
            </div>
            <div className="media-title">{song.title}</div>
            <div className="media-sub">{song.artistName}</div>
          </div>
        ))}
      </CarouselSection>
    );
  }

  function renderAlbumGrid(albums: StoredAlbum[], title: string) {
    if (albums.length === 0) return null;
    return (
      <CarouselSection title={title}>
        {albums.map((album) => (
          <div key={album.id} className="media-card carousel-card" onClick={() => onOpenAlbum(album)}>
            <div className="media-art-wrap">
              <img src={album.artworkUrl || '/icon.png'} alt={album.title} loading="lazy" />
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
              <img src={artist.artworkUrl || '/icon.png'} alt={artist.name} loading="lazy" />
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
              <img
                src="/for-you-icon.png"
                alt=""
                className={`mood-for-you-icon ${selectedMood === 'newbie' ? 'selected' : ''}`}
              />
            )}
            <span>{mood.id === 'newbie' && user.forYouUnlocked ? 'For You' : mood.label}</span>
          </button>
        ))}
      </div>

      {loading && (selectedMood === 'newbie' ? !homeFeed : !moodData) ? (
        <div className="home-loading-wrap">
          <div className="home-loading-indicator">
            <M3Loader size={44} color="#ffffff" />
          </div>
          <M3CardGridSkeleton count={12} />
        </div>
      ) : selectedMood !== 'newbie' && moodData ? (
        <>
          <QuickPicksGridSection
            songs={moodData.songs}
            title={`${MOOD_LIST.find((m) => m.id === selectedMood)?.label} Picks`}
          />
          {renderAlbumGrid(moodData.albums, 'Featured Albums')}
        </>
      ) : (
        <>
          {user.forYouUnlocked && listenAgainSongs.length > 0 && (
            <section className="section-block">
              <div className="section-header">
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
              </div>
              <div className="carousel-row">
                {listenAgainSongs.map((song) => (
                  <div
                    key={song.id}
                    className="media-card carousel-card"
                    onClick={() => void playSong(song, listenAgainSongs)}
                  >
                    <div className="media-art-wrap">
                      <img src={song.artworkUrl || '/icon.png'} alt={song.title} loading="lazy" />
                      <button
                        type="button"
                        className="media-play-fab"
                        aria-label={`Play ${song.title}`}
                      >
                        <Play size={18} fill="currentColor" />
                      </button>
                    </div>
                    <div className="media-title">{song.title}</div>
                    <div className="media-sub">Song · {song.artistName}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {homeFeed && (
            <>
              <QuickPicksGridSection songs={homeFeed.trendingSongs} title="Trending Songs" />
              {renderAlbumGrid(homeFeed.popularAlbums, 'Popular albums and singles')}
              {renderSongGrid(homeFeed.quickPicks, 'Quick picks')}
              {renderArtistGrid(homeFeed.topArtists, 'Featured artists')}
              {renderAlbumGrid(homeFeed.freshAlbums, 'Fresh Releases')}
            </>
          )}
        </>
      )}
    </div>
  );
}
