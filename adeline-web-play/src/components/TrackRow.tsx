import type { ReactNode } from 'react';
import { ThumbsUp, ListPlus, PlusCircle } from 'lucide-react';
import type { StoredSong } from '@shared/types';
import { addToQueue, playSong, usePlayer } from '../lib/playerStore';
import { toggleLikedSong, useUserStore } from '../lib/userStore';

export default function TrackRow({
  song,
  queue,
  index,
  onAddToPlaylist,
  onOpenArtist,
  offlineActions,
}: {
  song: StoredSong;
  queue?: StoredSong[];
  index?: number;
  onAddToPlaylist?: (song: StoredSong) => void;
  onOpenArtist?: (artistName: string) => void;
  offlineActions?: ReactNode;
}) {
  const player = usePlayer();
  const user = useUserStore();
  const isActive = player.currentSong?.id === song.id || (song.videoId && player.currentSong?.videoId === song.videoId);
  const isLiked = user.likedSongs.some((s) => s.id === song.id && s.liked);

  return (
    <div
      className={`track-row ${isActive ? 'active' : ''}`}
      tabIndex={0}
      aria-label={`Play ${song.title}`}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        void playSong(song, queue);
      }}
      onClick={() => void playSong(song, queue)}
    >
      {typeof index === 'number' && (
        <span style={{ width: 22, textAlign: 'center', fontSize: 13, color: isActive ? '#ffffff' : 'var(--muted)' }}>
          {index + 1}
        </span>
      )}
      <img src={song.artworkUrl || '/icon.png'} alt={song.title} className="track-thumb" loading="lazy" />
      <div className="track-meta">
        <div className="track-title">{song.title}</div>
        {onOpenArtist ? (
          <button type="button" className="track-artist track-artist-link" onClick={event => {
            event.stopPropagation();
            onOpenArtist(song.artistName);
          }}>{song.artistName}</button>
        ) : <div className="track-artist">{song.artistName}</div>}
      </div>

      <div className="track-actions" onClick={(e) => e.stopPropagation()}>
        {offlineActions ?? <>
          <button
            type="button"
            className={`icon-btn ${isLiked ? 'liked' : ''}`}
            title="Like"
            aria-label="Like"
            aria-pressed={isLiked}
            onClick={() => toggleLikedSong(song)}
          >
            <ThumbsUp size={16} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Add to queue"
            onClick={() => addToQueue(song)}
          >
            <ListPlus size={16} />
          </button>
          {onAddToPlaylist && (
            <button
              type="button"
              className="icon-btn"
              title="Add to playlist"
              onClick={() => onAddToPlaylist(song)}
            >
              <PlusCircle size={16} />
            </button>
          )}
        </>}
      </div>
    </div>
  );
}
