import { Clock, Play, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoredAlbum, StoredSong } from '@shared/types';
import { fetchSearchSuggestions, searchMusic, type SearchResults } from '../lib/musicApi';
import { recordSearchQuery, useUserStore } from '../lib/userStore';
import TrackRow from '../components/TrackRow';
import { M3Loader } from '../components/M3';

export default function SearchView({
  onOpenAlbum,
  onOpenArtist,
  onAddToPlaylist,
}: {
  onOpenAlbum: (album: StoredAlbum) => void;
  onOpenArtist: (name: string, browseId?: string) => void;
  onAddToPlaylist: (song: StoredSong) => void;
}) {
  const user = useUserStore();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setSuggestions([]);
      setResults(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchSearchSuggestions(clean, controller.signal).then((list) => {
        setSuggestions(list);
      });
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function runSearch(term: string) {
    const clean = term.trim();
    if (!clean) return;
    setQuery(clean);
    setSuggestions([]);
    setLoading(true);
    recordSearchQuery(clean);
    try {
      const data = await searchMusic(clean);
      setResults(data);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query);
        }}
        style={{ marginBottom: 20 }}
      >
        <div className="search-box">
          <Search size={18} color="var(--muted)" />
          <input
            type="text"
            placeholder="Search songs, albums, artists..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setQuery('');
                setResults(null);
                setSuggestions([]);
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </form>

      {suggestions.length > 0 && !results && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 22 }}>
          {suggestions.map((s) => (
            <button key={s} type="button" className="mood-chip" onClick={() => void runSearch(s)}>
              <Search size={13} />
              <span>{s}</span>
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="empty-state" style={{ padding: '56px 20px' }}>
          <M3Loader size={32} label="Searching..." />
        </div>
      )}

      {!loading && !results && user.searchHistory.length > 0 && (
        <section className="section-block">
          <div className="section-header">
            <h2 className="section-title">Recent Searches</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {user.searchHistory.slice(0, 12).map((item) => (
              <button
                key={item.query}
                type="button"
                className="mood-chip"
                onClick={() => void runSearch(item.query)}
              >
                <Clock size={13} />
                <span>{item.query}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && results && (
        <>
          {results.songs.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Songs</h2>
              </div>
              <div className="track-list">
                {results.songs.map((song) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    queue={results.songs}
                    onAddToPlaylist={onAddToPlaylist}
                    onOpenArtist={(name) => onOpenArtist(name)}
                  />
                ))}
              </div>
            </section>
          )}

          {results.albums.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Albums</h2>
              </div>
              <div className="card-grid">
                {results.albums.map((album) => (
                  <div key={album.id} className="media-card" onClick={() => onOpenAlbum(album)}>
                    <div className="media-art-wrap">
                      <img src={album.artworkUrl || '/icon.png'} alt={album.title} loading="lazy" />
                      <button type="button" className="media-play-fab">
                        <Play size={18} fill="currentColor" />
                      </button>
                    </div>
                    <div className="media-title">{album.title}</div>
                    <div className="media-sub">{album.artistName}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {results.artists.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Artists</h2>
              </div>
              <div className="card-grid">
                {results.artists.map((artist) => (
                  <div
                    key={artist.id}
                    className="media-card"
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
              </div>
            </section>
          )}

          {results.videos.length > 0 && (
            <section className="section-block">
              <div className="section-header">
                <h2 className="section-title">Videos</h2>
              </div>
              <div className="track-list">
                {results.videos.map((song) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    queue={results.videos}
                    onAddToPlaylist={onAddToPlaylist}
                    onOpenArtist={(name) => onOpenArtist(name)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
