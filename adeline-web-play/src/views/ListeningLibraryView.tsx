import { useEffect, useState } from 'react';
import type { StoredAlbum } from '@shared/types';
import { M3CardGridSkeleton, M3Loader, M3TrackListSkeleton } from '../components/M3';
import TrackRow from '../components/TrackRow';
import { useUserStore } from '../lib/userStore';
import { AlbumDetailView } from './DetailViews';

export default function ListeningLibraryView({ section }: { section: 'liked' | 'recent' }) {
  const user = useUserStore();
  const [album, setAlbum] = useState<StoredAlbum | null>(null);
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setEntering(false), 360);
    return () => window.clearTimeout(timer);
  }, []);

  const liked = section === 'liked';
  const songs = liked
    ? user.likedSongs.filter(song => song.liked)
    : [...user.playedSongsHistory].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  const albums = liked
    ? user.likedAlbums.filter(item => item.liked)
    : [...user.playedAlbumsHistory].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);

  if (album) {
    return (
      <div className="listening-library">
        <AlbumDetailView album={album} onBack={() => setAlbum(null)} />
      </div>
    );
  }

  return (
    <div className="listening-library" aria-busy={entering}>
      <header className="listening-library-heading">
        <h1>{liked ? 'Liked' : 'Recently played'}</h1>
      </header>
      {entering ? (
        <div className="home-loading-wrap">
          <div className="home-loading-indicator">
            <M3Loader size={44} />
          </div>
          <div aria-hidden="true">
            <M3TrackListSkeleton count={6} />
            <M3CardGridSkeleton count={6} />
          </div>
        </div>
      ) : songs.length === 0 && albums.length === 0 ? (
        <p className="listening-library-empty">
          {liked ? 'Like a song or album to save it here.' : 'Songs and albums you play will appear here.'}
        </p>
      ) : (
        <div className="listening-library-grid listening-library-ready">
          {songs.length > 0 && (
            <section>
              <h2>{liked ? 'Liked songs' : 'Recent songs'}</h2>
              <div className="track-list">
                {songs.map(song => <TrackRow key={song.id} song={song} queue={songs} />)}
              </div>
            </section>
          )}
          {albums.length > 0 && (
            <section className="listening-albums is-pinned">
              <h2>{liked ? 'Liked albums' : 'Recent albums'}</h2>
              <div className="card-grid">
                {albums.map(item => (
                  <button type="button" key={item.id} className="media-card" onClick={() => setAlbum(item)}>
                    <span className="media-art-wrap">
                      <img src={item.artworkUrl || '/icon.png'} alt="" loading="lazy"
                        onError={event => {
                          if (event.currentTarget.getAttribute('src') !== '/icon.png') event.currentTarget.src = '/icon.png';
                        }} />
                    </span>
                    <span className="media-title">{item.title}</span>
                    <span className="media-sub">{item.artistName}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
