import { ChevronLeft, ChevronRight, Play, Sparkles } from 'lucide-react';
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
import TrackRow from '../components/TrackRow';
import { M3CardGridSkeleton } from '../components/M3';

export default function HomeView({
  onOpenAlbum,
  onOpenArtist,
  onAddToPlaylist,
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

  function CarouselSection({ title, children }: { title: string; children: ReactNode }) {
    const rowRef = useRef<HTMLDivElement | null>(null);
    return (
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">{title}</h2>
          <div className="carousel-arrows">
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} left`}
              onClick={() => rowRef.current?.scrollBy({ left: -480, behavior: 'smooth' })}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="carousel-arrow-btn"
              aria-label={`Scroll ${title} right`}
              onClick={() => rowRef.current?.scrollBy({ left: 480, behavior: 'smooth' })}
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
            {mood.id === 'newbie' && (
              <img src="/for-you-icon.png" alt="" style={{ width: 16, height: 16, borderRadius: 4 }} />
            )}
            <span>{mood.label}</span>
          </button>
        ))}
      </div>

      {loading && !homeFeed ? (
        <M3CardGridSkeleton count={12} />
      ) : selectedMood !== 'newbie' && moodData ? (
        <>
          <section className="section-block">
            <div className="section-header">
              <h2 className="section-title">
                {MOOD_LIST.find((m) => m.id === selectedMood)?.label} Picks
              </h2>
            </div>
            <div className="track-list">
              {moodData.songs.map((song) => (
                <TrackRow
                  key={song.id}
                  song={song}
                  queue={moodData.songs}
                  onAddToPlaylist={onAddToPlaylist}
                  onOpenArtist={(name) => onOpenArtist(name)}
                />
              ))}
            </div>
          </section>
          {renderAlbumGrid(moodData.albums, 'Featured Albums')}
        </>
      ) : (
        <>
          {user.forYouUnlocked && forYouSongs.length > 0 ? (
            renderSongGrid(forYouSongs, 'Personalized For You')
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '14px 18px',
                borderRadius: 16,
                background: 'rgba(184, 242, 46, 0.08)',
                border: '1px solid rgba(184, 242, 46, 0.2)',
                marginBottom: 26,
              }}
            >
              <Sparkles size={20} color="#b8f22e" />
              <div style={{ fontSize: 13.5 }}>
                <strong>For You</strong> unlocks after playing 2 tracks. Play songs you love to personalize your home feed.
              </div>
            </div>
          )}

          {homeFeed && (
            <>
              {renderSongGrid(homeFeed.quickPicks, 'Quick Picks')}
              {renderAlbumGrid(homeFeed.popularAlbums, 'Popular Albums')}
              <section className="section-block">
                <div className="section-header">
                  <h2 className="section-title">Trending Songs</h2>
                </div>
                <div className="track-list">
                  {homeFeed.trendingSongs.map((song, idx) => (
                    <TrackRow
                      key={song.id}
                      song={song}
                      queue={homeFeed.trendingSongs}
                      index={idx}
                      onAddToPlaylist={onAddToPlaylist}
                      onOpenArtist={(name) => onOpenArtist(name)}
                    />
                  ))}
                </div>
              </section>
              {renderArtistGrid(homeFeed.topArtists, 'Top Artists')}
              {renderAlbumGrid(homeFeed.freshAlbums, 'Fresh Releases')}
            </>
          )}
        </>
      )}
    </div>
  );
}
