import { RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import type { StoredSong } from '@shared/types';
import { formatDuration } from '@shared/utils';
import { signInWithGooglePopup, signOutFirebase } from '../lib/firebase';
import {
  addSongToPlaylist,
  createPlaylist,
  syncNow,
  usePlaylists,
  useUserStore,
} from '../lib/userStore';
import { M3Loader } from './M3';
import UniversalPanel from './UniversalPanel';

export function PlaylistPickerModal({
  song,
  onClose,
}: {
  song: StoredSong | null;
  onClose: () => void;
}) {
  const playlists = usePlaylists();
  const [newName, setNewName] = useState('');

  async function handleCreate() {
    if (!newName.trim() || !song) return;
    const pl = await createPlaylist(newName);
    await addSongToPlaylist(pl.id, song);
    setNewName('');
    onClose();
  }

  return (
    <UniversalPanel open={song !== null} onClose={onClose} maxWidth={440}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16, textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>Add to Playlist</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{ fontSize: 13, color: 'var(--muted)' }}>
          {song?.title} · {song?.artistName}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            placeholder="New playlist name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            style={{
              flex: 1,
              height: 40,
              padding: '0 14px',
              borderRadius: 10,
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              outline: 'none',
            }}
          />
          <button type="button" className="btn-accent" style={{ height: 40 }} onClick={() => void handleCreate()}>
            Create
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {playlists.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 13, padding: '12px 0' }}>
              No playlists yet. Create one above.
            </div>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                className="nav-btn"
                style={{ justifyContent: 'space-between', background: 'rgba(255,255,255,0.04)' }}
                onClick={() => {
                  if (song) void addSongToPlaylist(pl.id, song).then(onClose);
                }}
              >
                <span>{pl.name}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{pl.songs.length} songs</span>
              </button>
            ))
          )}
        </div>
      </div>
    </UniversalPanel>
  );
}

export function ProfileModal({
  open,
  signedIn,
  onClose,
  onLogout,
}: {
  open: boolean;
  signedIn: boolean;
  onClose: () => void;
  onLogout: () => void;
}) {
  const user = useUserStore();
  const [busy, setBusy] = useState(false);

  async function handleSync() {
    setBusy(true);
    await syncNow();
    setBusy(false);
  }

  return (
    <UniversalPanel open={open} onClose={onClose} maxWidth={440}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16, textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>Profile & Cloud Sync</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src={(signedIn && user.profile.photoURL) || '/guest-avatar.svg'}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/guest-avatar.svg';
            }}
            style={{ width: 56, height: 56, borderRadius: 999, objectFit: 'cover' }}
          />
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>
              {signedIn ? user.profile.name || 'Adeline User' : 'Guest Session'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              {signedIn ? user.profile.email : 'Local IndexedDB storage active'}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            background: 'rgba(255,255,255,0.04)',
            padding: 14,
            borderRadius: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>Songs Played</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{user.playedSongsHistory.length}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>Listening Time</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{formatDuration(user.timeSpentSec)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>Favourites</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>
              {user.likedSongs.filter((s) => s.liked).length}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>Sync Status</div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: user.syncStatus === 'failed' ? 'var(--danger)' : 'var(--accent)',
                marginTop: 4,
              }}
            >
              {signedIn ? user.syncStatus : 'Local Only'}
            </div>
          </div>
        </div>

        {signedIn && user.syncStatus === 'failed' && user.lastError && (
          <div style={{ fontSize: 12.5, color: 'var(--danger)', lineHeight: 1.4 }}>
            {user.lastError}
          </div>
        )}

        {signedIn ? (
          <>
            <button
              type="button"
              className="btn-accent"
              onClick={() => void handleSync()}
              disabled={busy || user.syncStatus === 'syncing'}
            >
              {user.syncStatus === 'syncing' ? (
                <M3Loader size={18} color="#0b0b0c" />
              ) : (
                <RefreshCw size={16} />
              )}
              <span>{user.syncStatus === 'syncing' ? 'Syncing with Firebase...' : 'Sync Now'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void signOutFirebase();
                onLogout();
                onClose();
              }}
            >
              Sign Out
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                void signInWithGooglePopup().then(onClose).catch(() => undefined);
              }}
            >
              <img src="/google-logo.png" alt="" style={{ width: 18, height: 18 }} />
              <span>Sign in with Google to Sync</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                onLogout();
                onClose();
              }}
            >
              Exit Guest Mode
            </button>
          </>
        )}
      </div>
    </UniversalPanel>
  );
}
