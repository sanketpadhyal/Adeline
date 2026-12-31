import { useEffect, useRef, useState } from 'react';
import type { StoredAlbum } from '@shared/types';
import { searchMusic, type FeedArtist, type SearchResults } from '../lib/musicApi';
import TrackRow from '../components/TrackRow';
import { M3Loader, M3TrackListSkeleton } from '../components/M3';
import { AlbumDetailView, ArtistDetailView } from './DetailViews';

const filters = ['All', 'Songs', 'Videos', 'Albums', 'Artists'] as const;
type Filter = typeof filters[number];
type SearchState = { results: SearchResults } | { error: true };

export default function SearchView({ query }: { query: string }) {
  const resultsPage = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState<SearchState>();
  const [attempt, setAttempt] = useState(0);
  const [artist, setArtist] = useState<FeedArtist>();
  const [album, setAlbum] = useState<StoredAlbum>();

  useEffect(() => {
    const controller = new AbortController();
    void searchMusic(query, controller.signal).then(results => {
      if (!controller.signal.aborted) setSearch({ results });
    }).catch(() => {
      if (!controller.signal.aborted) setSearch({ error: true });
    });
    return () => controller.abort();
  }, [query, attempt]);

  if (album) {
    return <div className="listening-library"><AlbumDetailView album={album} onBack={() => setAlbum(undefined)} /></div>;
  }
  if (artist) {
    return <div className="listening-library"><ArtistDetailView artistName={artist.name} browseId={artist.browseId}
      onBack={() => setArtist(undefined)} onOpenAlbum={setAlbum} /></div>;
  }

  const results = search && 'results' in search ? search.results : undefined;
  const tracks = [
    { label: 'Songs', items: results?.songs ?? [] },
    { label: 'Videos', items: results?.videos ?? [] },
  ];
  const albums = results?.albums ?? [];
  const artists = results?.artists ?? [];
  const topArtist = artists[0];
  const topSongs = results?.songs.slice(0, 3) ?? [];
  const hasItems = filter === 'All'
    ? !!(albums.length || artists.length || tracks.some(group => group.items.length))
    : filter === 'Albums' ? !!albums.length : filter === 'Artists' ? !!artists.length
    : tracks.some(group => group.label === filter && group.items.length > 0);

  return (
    <div ref={resultsPage} className="listening-library web-search-page">
      <header className="listening-library-heading"><h1>Results for “{query}”</h1></header>
      <div className="pill-tabs" aria-label="Filter search results">
        {filters.map(item => (
          <button type="button" className={`pill-tab ${filter === item ? 'active' : ''}`}
            aria-pressed={filter === item} key={item} onClick={() => setFilter(item)}>{item}</button>
        ))}
      </div>
      {!search && (
        <div className="home-loading-wrap" aria-busy="true">
          <div className="home-loading-indicator"><M3Loader size={36} /></div>
          <div aria-hidden="true"><M3TrackListSkeleton count={6} /></div>
        </div>
      )}
      {search && 'error' in search && (
        <div className="empty-state">
          <p>Search couldn’t load.</p>
          <button type="button" className="pill-tab" onClick={() => {
            setSearch(undefined);
            setAttempt(value => value + 1);
          }}>Try again</button>
        </div>
      )}
      {results && !hasItems && <p className="empty-state">No {filter === 'All' ? 'results' : filter.toLowerCase()} found for “{query}”.</p>}
      {filter === 'All' && (topArtist || topSongs.length > 0) && (
        <section className="section-block">
          <h2 className="section-title">Top results</h2>
          <div className="web-search-top">
            {topArtist && (
              <button type="button" className="web-search-artist" onClick={() => setArtist(topArtist)}>
                <img src={topArtist.artworkUrl || '/icon.png'} alt="" />
                <span><strong>{topArtist.name}</strong><small>Artist</small></span>
              </button>
            )}
            <div className="track-list">
              {topSongs.map(song => <TrackRow key={song.id} song={song} />)}
            </div>
          </div>
        </section>
      )}
      {tracks.map(({ label, items }) => (filter === 'All' || filter === label) && items.length > 0 && (
        <section key={label} className="section-block">
          <h2 className="section-title">{label}</h2>
          <div className="track-list">
            {(filter === 'All' ? items.slice(0, 5) : items).map(song => <TrackRow key={song.id} song={song} />)}
          </div>
          {filter === 'All' && items.length > 5 && (
            <button className="pill-tab" type="button" onClick={() => {
              setFilter(label === 'Songs' ? 'Songs' : 'Videos');
              resultsPage.current?.closest('main')?.scrollTo({
                top: 0,
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
              });
            }}>
              See all {label.toLowerCase()}
            </button>
          )}
        </section>
      ))}
      {(filter === 'All' || filter === 'Albums') && albums.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">Albums</h2>
          <div className="card-grid">
            {albums.map(item => (
              <button className="media-card" type="button" key={item.id} onClick={() => setAlbum(item)}>
                <span className="media-art-wrap"><img src={item.artworkUrl || '/icon.png'} alt="" loading="lazy" /></span>
                <span className="media-title">{item.title}</span><span className="media-sub">{item.artistName}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {(filter === 'All' || filter === 'Artists') && artists.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">Artists</h2>
          <div className="card-grid">
            {artists.map(item => (
              <button className="media-card" type="button" key={item.id} onClick={() => setArtist(item)}>
                <span className="media-art-wrap round"><img src={item.artworkUrl || '/icon.png'} alt="" loading="lazy" /></span>
                <span className="media-title">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
