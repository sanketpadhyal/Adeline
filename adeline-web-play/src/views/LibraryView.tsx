import { ListMusic, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { StoredAlbum, StoredSong, WebPlaylist } from '@shared/types';
import { createPlaylist, deletePlaylist, usePlaylists, useUserStore } from '../lib/userStore';
import TrackRow from '../components/TrackRow';

export type LibraryTab = 'favourites' | 'recent' | 'playlists';

export default function LibraryView({
  initialTab = 'favourites',
  onOpenAlbum,
  onOpenArtist,
  onOpenPlaylist,
  onAddToPlaylist,
}: {
  initialTab?: LibraryTab;
  onOpenAlbum: (album: StoredAlbum) => void;
  onOpenArtist: (name: string) => void;
  onOpenPlaylist: (playlist: WebPlaylist) => void;
  onAddToPlaylist: (song: StoredSong) => void;
}) {
  const user = useUserStore();
  const playlists = usePlaylists();
  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [playlistName, setPlaylistName] = useState('');

  const likedSongs = user.likedSongs.filter((s) => s.liked);
  const likedAlbums = user.likedAlbums.filter((a) => a.liked);

  async function handleCreatePlaylist() {
    if (!playlistName.trim()) return;
    await createPlaylist(playlistName);
    setPlaylistName('');
  }

  return (
    <div>
      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${tab === 'favourites' ? 'active' : ''}`}
          onClick={() => setTab('favourites')}
        >
          Favourites ({likedSongs.length})
        </button>
        <button
          type="button"
          className={`pill-tab ${tab === 'recent' ? 'active' : ''}`}
          onClick={() => setTab('recent')}
        >
          Recent ({user.playedSongsHistory.length})
        </button>
        <button
          type="button"
          className={`pill-tab ${tab === 'playlists' ? 'active' : ''}`}
          onClick={() => setTab('playlists')}
        >
          Playlists ({playlists.length})
        </button>
      </div>

      {tab === 'favourites' && (
        <>
          {likedSongs.length === 0 && likedAlbums.length === 0 ? (
            <div className="empty-state">No favourites yet. Tap the Like button on any song or album.</div>
          ) : (
            <>
              {likedSongs.length > 0 && (
                <section className="section-block">
                  <div className="section-header">
                    <h2 className="section-title">Liked Songs</h2>
                  </div>
                  <div className="track-list">
                    {likedSongs.map((song) => (
                      <TrackRow
                        key={song.id}
                        song={song}
                        queue={likedSongs}
                        onAddToPlaylist={onAddToPlaylist}
                        onOpenArtist={onOpenArtist}
                      />
                    ))}
                  </div>
                </section>
              )}

              {likedAlbums.length > 0 && (
                <section className="section-block">
                  <div className="section-header">
                    <h2 className="section-title">Liked Albums</h2>
                  </div>
                  <div className="card-grid">
                    {likedAlbums.map((album) => (
                      <div key={album.id} className="media-card" onClick={() => onOpenAlbum(album)}>
                        <div className="media-art-wrap">
                          <img src={album.artworkUrl || '/icon.png'} alt={album.title} />
                        </div>
                        <div className="media-title">{album.title}</div>
                        <div className="media-sub">{album.artistName}</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      {tab === 'recent' && (
        <>
          {user.playedSongsHistory.length === 0 ? (
            <div className="empty-state">Your listening history will appear here once you play tracks.</div>
          ) : (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Recently Played</h2>
              </div>
              <div className="track-list">
                {user.playedSongsHistory.map((song) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    queue={user.playedSongsHistory}
                    onAddToPlaylist={onAddToPlaylist}
                    onOpenArtist={onOpenArtist}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'playlists' && (
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 22, maxWidth: 440 }}>
            <input
              type="text"
              placeholder="New playlist name..."
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              style={{
                flex: 1,
                height: 42,
                padding: '0 14px',
                borderRadius: 12,
                background: 'var(--surface)',
                border: '1px solid var(--line)',
                outline: 'none',
              }}
            />
            <button type="button" className="btn-accent" style={{ height: 42 }} onClick={() => void handleCreatePlaylist()}>
              <Plus size={16} />
              <span>Create</span>
            </button>
          </div>

          {playlists.length === 0 ? (
            <div className="empty-state">Create playlists above to organize your favourite tracks locally in IndexedDB.</div>
          ) : (
            <div className="card-grid">
              {playlists.map((pl) => (
                <div key={pl.id} className="media-card" onClick={() => onOpenPlaylist(pl)}>
                  <div
                    className="media-art-wrap"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    {pl.songs[0]?.artworkUrl ? (
                      <img src={pl.songs[0].artworkUrl} alt={pl.name} />
                    ) : (
                      <ListMusic size={42} color="var(--muted)" />
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="media-title">{pl.name}</div>
                      <div className="media-sub">{pl.songs.length} songs</div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deletePlaylist(pl.id);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
