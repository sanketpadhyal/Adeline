import { ArrowLeft, ThumbsUp, Play, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoredAlbum, StoredSong, WebPlaylist } from '@shared/types';
import { fetchAlbumTracks, fetchArtistDetails, type AlbumTrack, type ArtistDetails } from '../lib/musicApi';
import { playSong } from '../lib/playerStore';
import {
  recordAlbumPlay,
  removeSongFromPlaylist,
  toggleLikedAlbum,
  usePlaylists,
  useUserStore,
} from '../lib/userStore';
import TrackRow from '../components/TrackRow';
import { M3TrackListSkeleton } from '../components/M3';

export function AlbumDetailView({
  album,
  onBack,
  onOpenArtist,
  onAddToPlaylist,
}: {
  album: StoredAlbum;
  onBack: () => void;
  onOpenArtist?: (name: string) => void;
  onAddToPlaylist?: (song: StoredSong) => void;
}) {
  const user = useUserStore();
  const [tracks, setTracks] = useState<AlbumTrack[]>([]);
  const [loading, setLoading] = useState(true);

  const isLiked = user.likedAlbums.some((a) => a.id === album.id && a.liked);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchAlbumTracks(album)
      .then((list) => {
        if (active) setTracks(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [album]);

  function handlePlayAll(shuffled = false) {
    if (tracks.length === 0) return;
    recordAlbumPlay(album);
    const list = shuffled ? [...tracks].sort(() => Math.random() - 0.5) : tracks;
    void playSong(list[0], list);
  }

  return (
    <div>
      <button type="button" className="nav-btn" style={{ marginBottom: 14, paddingLeft: 6 }} onClick={onBack}>
        <ArrowLeft size={18} />
        <span>Back</span>
      </button>

      <div className="hero-banner">
        <img src={album.artworkUrl || '/icon.png'} alt={album.title} />
        <div className="hero-meta">
          <div className="hero-kind">{album.kindLabel ?? 'Album'}</div>
          <h1 className="hero-title">{album.title}</h1>
          <button
            type="button"
            className="hero-sub"
            style={{ textAlign: 'left' }}
            onClick={() => onOpenArtist?.(album.artistName)}
            disabled={!onOpenArtist}
          >
            {album.artistName}
          </button>
          <div className="hero-actions">
            <button type="button" className="btn-accent" onClick={() => handlePlayAll(false)}>
              <Play size={16} fill="currentColor" />
              <span>Play</span>
            </button>
            <button type="button" className="btn-secondary" style={{ width: 'auto', padding: '0 18px' }} onClick={() => handlePlayAll(true)}>
              <Shuffle size={15} />
              <span>Shuffle</span>
            </button>
            <button
              type="button"
              className={`icon-btn ${isLiked ? 'liked' : ''}`}
              aria-label="Like album"
              aria-pressed={isLiked}
              onClick={() => toggleLikedAlbum(album)}
            >
              <ThumbsUp size={22} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <M3TrackListSkeleton count={8} />
      ) : tracks.length === 0 ? (
        <div className="empty-state">No tracks found for this release.</div>
      ) : (
        <div className="track-list">
          {tracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              song={track}
              queue={tracks}
              index={idx}
              onAddToPlaylist={onAddToPlaylist}
              onOpenArtist={onOpenArtist}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ArtistDetailView({
  artistName,
  browseId,
  onBack,
  onOpenAlbum,
  onAddToPlaylist,
}: {
  artistName: string;
  browseId?: string;
  onBack: () => void;
  onOpenAlbum: (album: StoredAlbum) => void;
  onAddToPlaylist?: (song: StoredSong) => void;
}) {
  const [details, setDetails] = useState<ArtistDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchArtistDetails(artistName, browseId)
      .then((data) => {
        if (active) setDetails(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [artistName, browseId]);

  return (
    <div>
      <button type="button" className="nav-btn" style={{ marginBottom: 14, paddingLeft: 6 }} onClick={onBack}>
        <ArrowLeft size={18} />
        <span>Back</span>
      </button>

      {loading ? (
        <M3TrackListSkeleton count={6} />
      ) : !details ? (
        <div className="empty-state">Artist profile not found.</div>
      ) : (
        <>
          <div className="hero-banner">
            <img src={details.photoUrl || '/icon.png'} alt={details.name} className="round" />
            <div className="hero-meta">
              <div className="hero-kind">Artist</div>
              <h1 className="hero-title">{details.name}</h1>
              {details.subscribers && <div className="hero-sub">{details.subscribers}</div>}
              {details.songs.length > 0 && (
                <div className="hero-actions">
                  <button
                    type="button"
                    className="btn-accent"
                    onClick={() => void playSong(details.songs[0], details.songs)}
                  >
                    <Play size={16} fill="currentColor" />
                    <span>Play Top Songs</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {details.songs.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Top Songs</h2>
              </div>
              <div className="track-list">
                {details.songs.map((song, idx) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    queue={details.songs}
                    index={idx}
                    onAddToPlaylist={onAddToPlaylist}
                  />
                ))}
              </div>
            </section>
          )}

          {details.albums.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Albums & Singles</h2>
              </div>
              <div className="card-grid">
                {details.albums.map((album) => (
                  <button type="button" key={album.id} className="media-card home-detail-card" onClick={() => onOpenAlbum(album)}>
                    <span className="media-art-wrap">
                      <img src={album.artworkUrl || '/icon.png'} alt={album.title} />
                    </span>
                    <span className="media-title">{album.title}</span>
                    <span className="media-sub">{album.kindLabel ?? 'Album'}</span>
                    </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function PlaylistDetailView({
  playlistId,
  onBack,
  onOpenArtist,
}: {
  playlistId: string;
  onBack: () => void;
  onOpenArtist: (name: string) => void;
}) {
  const playlists = usePlaylists();
  const playlist: WebPlaylist | undefined = playlists.find((p) => p.id === playlistId);

  if (!playlist) {
    return (
      <div>
        <button type="button" className="nav-btn" onClick={onBack}>
          <ArrowLeft size={18} />
          <span>Back</span>
        </button>
        <div className="empty-state">Playlist not found.</div>
      </div>
    );
  }

  return (
    <div>
      <button type="button" className="nav-btn" style={{ marginBottom: 14, paddingLeft: 6 }} onClick={onBack}>
        <ArrowLeft size={18} />
        <span>Back</span>
      </button>

      <div className="hero-banner">
        <img src={playlist.songs[0]?.artworkUrl || '/icon.png'} alt={playlist.name} />
        <div className="hero-meta">
          <div className="hero-kind">Playlist</div>
          <h1 className="hero-title">{playlist.name}</h1>
          <div className="hero-sub">{playlist.songs.length} tracks</div>
          {playlist.songs.length > 0 && (
            <div className="hero-actions">
              <button
                type="button"
                className="btn-accent"
                onClick={() => void playSong(playlist.songs[0], playlist.songs)}
              >
                <Play size={16} fill="currentColor" />
                <span>Play All</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {playlist.songs.length === 0 ? (
        <div className="empty-state">This playlist has no songs yet.</div>
      ) : (
        <div className="track-list">
          {playlist.songs.map((song, idx) => (
            <div key={song.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <TrackRow song={song} queue={playlist.songs} index={idx} onOpenArtist={onOpenArtist} />
              </div>
              <button
                type="button"
                className="icon-btn"
                title="Remove from playlist"
                onClick={() => void removeSongFromPlaylist(playlist.id, song.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
