import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { StoredSong } from '@shared/types';
import { searchMusic, type FeedArtist } from '../lib/musicApi';
import { playSong } from '../lib/playerStore';
import { recordSearchQuery } from '../lib/userStore';
import { M3Loader } from './M3';

export default function SearchDropdown({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (q: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [songs, setSongs] = useState<StoredSong[]>([]);
  const [artists, setArtists] = useState<FeedArtist[]>([]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (!q) {
      setSongs([]);
      setArtists([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      void searchMusic(q, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          setSongs(res.songs.slice(0, 6));
          setArtists(res.artists.slice(0, 4));
        })
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const query = value.trim();
  const suggestions = query
    ? Array.from(
        new Set([
          ...artists.map((a) => a.name),
          ...songs.map((s) => s.title),
        ])
      ).slice(0, 3)
    : [];

  return (
    <div ref={wrapRef} className="topbar-search-wrap">
      <form
        className={`topbar-search ${open && query ? 'is-open' : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!query) return;
          recordSearchQuery(query);
          onSubmit(query);
          setOpen(false);
        }}
      >
        <Search size={20} color="rgba(255, 255, 255, 0.68)" />
        <input
          type="text"
          placeholder="What do you want to play?"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
        />
        {query && (
          <button
            type="button"
            className="topbar-search-clear"
            aria-label="Clear search"
            onClick={() => {
              onChange('');
              setSongs([]);
              setArtists([]);
            }}
          >
            <X size={16} />
          </button>
        )}
      </form>

      {open && query && (
        <div className="apple-search-dd" role="listbox" aria-label="Search results">
          {loading && songs.length === 0 && artists.length === 0 ? (
            <div className="apple-search-loading">
              <M3Loader size={24} color="#ffffff" />
            </div>
          ) : (
            <>
              {suggestions.map((text) => (
                <button
                  key={`sug-${text}`}
                  type="button"
                  className="apple-search-sug"
                  onClick={() => {
                    onChange(text);
                    recordSearchQuery(text);
                    onSubmit(text);
                  }}
                >
                  <Search size={15} color="rgba(255, 255, 255, 0.56)" />
                  <span>{text}</span>
                </button>
              ))}

              {artists.map((artist) => (
                <button
                  key={`art-${artist.id}`}
                  type="button"
                  className="apple-search-row"
                  onClick={() => {
                    onChange(artist.name);
                    recordSearchQuery(artist.name);
                    onSubmit(artist.name);
                    setOpen(false);
                  }}
                >
                  <img
                    src={artist.artworkUrl || '/icon.png'}
                    alt=""
                    className="apple-search-art round"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/icon.png';
                    }}
                  />
                  <span className="apple-search-meta">
                    <span className="apple-search-title">{artist.name}</span>
                    <span className="apple-search-sub">Artist</span>
                  </span>
                </button>
              ))}

              {songs.map((song) => (
                <button
                  key={`sng-${song.id}`}
                  type="button"
                  className="apple-search-row"
                  onClick={() => {
                    recordSearchQuery(query);
                    void playSong(song, songs);
                    setOpen(false);
                  }}
                >
                  <img
                    src={song.artworkUrl || '/icon.png'}
                    alt=""
                    className="apple-search-art"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/icon.png';
                    }}
                  />
                  <span className="apple-search-meta">
                    <span className="apple-search-title">{song.title}</span>
                    <span className="apple-search-sub">Song · {song.artistName}</span>
                  </span>
                </button>
              ))}

              {!loading && songs.length === 0 && artists.length === 0 && (
                <div className="apple-search-empty">No results for &ldquo;{query}&rdquo;</div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
