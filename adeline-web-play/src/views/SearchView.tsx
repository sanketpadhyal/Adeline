import { useEffect, useRef, useState } from 'react';
import type { StoredAlbum } from '@shared/types';
import { searchMusic, searchMusicPage, uniqueSearchItems, type FeedArtist, type SearchCategory, type SearchResults } from '../lib/musicApi';
import TrackRow from '../components/TrackRow';
import { M3Loader, M3TrackListSkeleton } from '../components/M3';
import { AlbumDetailView, ArtistDetailView } from './DetailViews';

const filters = ['All', 'Songs', 'Videos', 'Albums', 'Artists'] as const;
type Filter = typeof filters[number];
type SearchState = { results: SearchResults } | { error: true };
type CategoryPage = { results: SearchResults; continuation?: string; consumed: string[] };
const categoryForFilter = { Songs: 'songs', Videos: 'videos', Albums: 'albums', Artists: 'artists' } as const;

export default function SearchView({ query }: { query: string }) {
  const resultsPage = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState<SearchState>();
  const [attempt, setAttempt] = useState(0);
  const [artist, setArtist] = useState<FeedArtist>();
  const [album, setAlbum] = useState<StoredAlbum>();
  const [pages, setPages] = useState<Partial<Record<SearchCategory, CategoryPage>>>({});
  const [pending, setPending] = useState<SearchCategory>();
  const [pageError, setPageError] = useState<SearchCategory>();
  const pageRequest = useRef<AbortController | null>(null);

  useEffect(() => () => pageRequest.current?.abort(), [query]);

  async function loadMore(category: SearchCategory) {
    if (pageRequest.current) return;
    const previous = pages[category];
    if (previous && !previous.continuation) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setPending(category);
    setPageError(undefined);
    try {
      const next = await searchMusicPage(query, category, previous?.continuation, controller.signal);
      if (controller.signal.aborted) return;
      const consumed = previous?.continuation ? [...previous.consumed, previous.continuation] : [];
      setPages(current => ({
        ...current,
        [category]: {
          results: {
            songs: uniqueSearchItems([...(previous?.results.songs ?? []), ...next.results.songs]),
            videos: uniqueSearchItems([...(previous?.results.videos ?? []), ...next.results.videos]),
            albums: uniqueSearchItems([...(previous?.results.albums ?? []), ...next.results.albums]),
            artists: uniqueSearchItems([...(previous?.results.artists ?? []), ...next.results.artists]),
          },
          continuation: next.continuation && !consumed.includes(next.continuation) ? next.continuation : undefined,
          consumed,
        },
      }));
    } catch {
      if (!controller.signal.aborted) setPageError(category);
    } finally {
      if (pageRequest.current === controller) {
        pageRequest.current = null;
        if (!controller.signal.aborted) setPending(undefined);
      }
    }
  }

  function selectFilter(next: Filter) {
    setFilter(next);
    resultsPage.current?.closest('main')?.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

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
  const category = filter === 'All' ? undefined : categoryForFilter[filter];
  const page = category ? pages[category] : undefined;
  const canLoadMore = results && category && (!page || page.continuation);
  const songs = uniqueSearchItems([...(results?.songs ?? []), ...(pages.songs?.results.songs ?? [])]);
  const videos = uniqueSearchItems([...(results?.videos ?? []), ...(pages.videos?.results.videos ?? [])]);
  const albums = uniqueSearchItems([...(results?.albums ?? []), ...(pages.albums?.results.albums ?? [])]);
  const artists = uniqueSearchItems([...(results?.artists ?? []), ...(pages.artists?.results.artists ?? [])]);
  const topArtist = artists[0];
  const topSongs = songs.slice(0, 3);
  const songIds = new Set(songs.map(song => song.videoId ?? song.id));
  const tracks = [
    { label: 'Songs' as const, items: filter === 'All' ? songs.slice(3) : songs },
    { label: 'Videos' as const, items: filter === 'All' ? videos.filter(video => !songIds.has(video.videoId ?? video.id)) : videos },
  ];
  const hasItems = filter === 'All'
    ? !!(albums.length || artists.length || songs.length || videos.length)
    : filter === 'Albums' ? !!albums.length : filter === 'Artists' ? !!artists.length
    : tracks.some(group => group.label === filter && group.items.length > 0);
  const shownArtists = filter === 'All' ? artists.slice(1, 7) : artists;
  const shownAlbums = filter === 'All' ? albums.slice(0, 6) : albums;

  return (
    <div ref={resultsPage} className="listening-library web-search-page">
      <header className="listening-library-heading"><h1>Results for “{query}”</h1></header>
      <div className="pill-tabs" aria-label="Filter search results">
        {filters.map(item => (
          <button type="button" className={`pill-tab ${filter === item ? 'active' : ''}`}
            aria-pressed={filter === item} key={item} onClick={() => selectFilter(item)}>{item}</button>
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
      {results && !hasItems && !canLoadMore && <p className="empty-state">No {filter === 'All' ? 'results' : filter.toLowerCase()} found for “{query}”.</p>}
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
          {filter === 'All' && (
            <button className="pill-tab" type="button" onClick={() => selectFilter(label)}>
              See all {label.toLowerCase()}
            </button>
          )}
        </section>
      ))}
      {(filter === 'All' || filter === 'Albums') && albums.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">Albums</h2>
          <div className="card-grid">
            {shownAlbums.map(item => (
              <button className="media-card" type="button" key={item.id} onClick={() => setAlbum(item)}>
                <span className="media-art-wrap"><img src={item.artworkUrl || '/icon.png'} alt="" loading="lazy" /></span>
                <span className="media-title">{item.title}</span><span className="media-sub">{item.artistName}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {(filter === 'All' || filter === 'Artists') && shownArtists.length > 0 && (
        <section className="section-block">
          <h2 className="section-title">Artists</h2>
          <div className="card-grid">
            {shownArtists.map(item => (
              <button className="media-card" type="button" key={item.id} onClick={() => setArtist(item)}>
                <span className="media-art-wrap round"><img src={item.artworkUrl || '/icon.png'} alt="" loading="lazy" /></span>
                <span className="media-title">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {filter === 'All' && !!results && (
        <div className="search-pagination">
          <span>Browse more results</span>
          {filters.slice(1).map(item => (
            <button key={item} className="pill-tab" type="button" onClick={() => selectFilter(item)}>{item}</button>
          ))}
        </div>
      )}
      {canLoadMore && category && (
        <div className="search-pagination">
          {pageError === category && <p role="alert">More results couldn’t load.</p>}
          <button className="pill-tab" type="button" disabled={!!pending} onClick={() => void loadMore(category)}>
            {pending === category ? <M3Loader size={16} label="Loading more" />
              : pageError === category ? 'Try again' : `Load more ${category}`}
          </button>
        </div>
      )}
    </div>
  );
}
