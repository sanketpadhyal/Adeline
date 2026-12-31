import { Download, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoredSong } from '@shared/types';
import TrackRow from '../components/TrackRow';
import { M3TrackListSkeleton } from '../components/M3';
import { importOfflineAudio, listOfflineAudio, readOfflineAudio, removeOfflineAudio } from '../lib/offlineAudio';

export default function OfflineLibraryView({ cached }: { cached: boolean }) {
  const [tracks, setTracks] = useState<StoredSong[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void listOfflineAudio().then(items => {
      if (active) setTracks(items);
    }).catch(() => {
      if (!active) return;
      setTracks([]);
      setError('Offline storage is unavailable in this browser.');
    });
    return () => { active = false; };
  }, []);

  async function updateFiles(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Couldn’t update offline audio.');
    } finally {
      const items = await listOfflineAudio().catch(() => undefined);
      if (items) setTracks(items);
      setBusy(false);
    }
  }

  async function saveFile(song: StoredSong) {
    const blob = await readOfflineAudio(song);
    if (!blob) throw new Error('This file is no longer available offline.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = new URLSearchParams(song.id.slice('offline:'.length)).get('name') ?? song.title;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="listening-library">
      <header className="listening-library-heading">
        <h1>{cached ? 'Cached audio' : 'Downloads'}</h1>
      </header>
      <div className="offline-library-actions">
        <label className="pill-tab">
          <Upload size={16} /> Import audio
          <input type="file" accept="audio/*,.flac,.opus" multiple disabled={busy}
            onChange={event => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
              if (!files.length) return;
              void updateFiles(async () => {
                for (const file of files) await importOfflineAudio(file);
              });
            }} />
        </label>
        {busy && <span role="status">Updating offline audio…</span>}
      </div>
      {error && <p role="alert" className="listening-library-empty">{error}</p>}
      {!tracks ? <M3TrackListSkeleton count={4} /> : tracks.length === 0 ? (
        <p className="listening-library-empty">Import audio files to play them offline on this device.</p>
      ) : (
        <div className="track-list">
          {tracks.map(song => (
            <TrackRow key={song.id} song={song} queue={tracks} offlineActions={
              <>
                <button type="button" className="icon-btn" aria-label="Save file" disabled={busy}
                  onClick={() => void updateFiles(() => saveFile(song))}><Download size={17} /></button>
                <button type="button" className="icon-btn" aria-label="Remove offline file" disabled={busy}
                  onClick={() => void updateFiles(() => removeOfflineAudio(song))}><Trash2 size={17} /></button>
              </>
            } />
          ))}
        </div>
      )}
    </section>
  );
}
