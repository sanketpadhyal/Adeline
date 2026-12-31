import { CheckCircle2, CircleAlert, Clock3, Cloud, CloudOff, X } from 'lucide-react';
import { useRef } from 'react';
import { IoCloudUploadOutline } from 'react-icons/io5';
import { formatDurationCompact } from '@shared/utils';
import { syncNow, useUserStore } from '../lib/userStore';
import { M3Loader } from './M3';

export default function CloudStatusButton({ signedIn, onProfile }: { signedIn: boolean; onProfile: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const user = useUserStore();
  const syncing = signedIn && user.syncStatus === 'syncing';
  const pending = signedIn && (user.syncPending || user.syncStatus === 'failed');
  const title = !signedIn ? 'Local mode only' : syncing ? 'Syncing with cloud' : pending ? 'Sync pending'
    : user.lastSyncedAt ? 'All synced' : 'Ready to sync';
  const showPendingArt = !signedIn || pending || syncing || !user.lastSyncedAt;

  function closePanel() {
    const panel = dialog.current;
    if (!panel?.open) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) panel.close();
    else panel.dataset.closing = 'true';
  }
  const totalLikes = user.likedSongs.filter(item => item.liked).length +
    user.likedAlbums.filter(item => item.liked).length;

  return (
    <>
      <button type="button" className="icon-btn cloud-status-trigger" aria-label="Cloud sync status"
        title={title} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {signedIn ? <Cloud size={21} /> : <CloudOff size={21} />}
        {pending && <span className="cloud-status-dot" aria-hidden="true" />}
      </button>
      <dialog ref={dialog} className="install-dialog cloud-status-dialog" aria-label="Cloud sync"
        onCancel={event => { event.preventDefault(); closePanel(); }}
        onClick={event => { if (event.target === event.currentTarget) closePanel(); }}
        onAnimationEnd={event => {
          if (event.target === event.currentTarget && event.animationName === 'cloud-panel-out') {
            event.currentTarget.close();
          }
        }}
        onClose={event => { delete event.currentTarget.dataset.closing; }}>
        <div className="cloud-panel-content">
          <button type="button" className="icon-btn cloud-panel-close" aria-label="Close" onClick={closePanel}>
            <X size={20} />
          </button>
          <div className="cloud-panel-art" data-pending={showPendingArt} aria-hidden="true">
            <img src="/cloud-synced.jpg" alt="" width="512" height="288" />
            <img src="/cloud-pending.jpg" alt="" width="512" height="288" />
          </div>
          <div className="cloud-panel-status" role="status">
            <h2>{title}</h2>
            <p>
              {!signedIn ? 'Sign in to sync your likes and listening history across devices.'
                : user.lastError || (user.lastSyncedAt
                  ? `Last synced ${new Date(user.lastSyncedAt).toLocaleString()}`
                  : 'Your library is ready to sync.')}
            </p>
          </div>
          <dl>
            <div><dt>Played</dt><dd>{user.playedSongsHistory.length}</dd></div>
            <div><dt>Liked</dt><dd>{totalLikes}</dd></div>
            <div><dt>Time spent</dt><dd>{formatDurationCompact(user.timeSpentSec)}</dd></div>
          </dl>
          {signedIn ? (
            <button type="button" className="btn-accent cloud-panel-action" disabled={syncing}
              onClick={() => void syncNow()}>
              {syncing ? <M3Loader size={18} color="currentColor" label="Syncing" /> : <><IoCloudUploadOutline size={20} /> Sync now</>}
            </button>
          ) : (
            <button type="button" className="btn-accent cloud-panel-action" onClick={() => {
              dialog.current?.close();
              onProfile();
            }}>Open profile</button>
          )}
          <section className="cloud-panel-history">
            <h3>Recent sync activity</h3>
            {user.syncHistory.length === 0 ? <p>No sync history yet.</p> : (
              <ul>
                {user.syncHistory.slice(0, 2).map(entry => {
                  const Icon = entry.status === 'synced' ? CheckCircle2 : entry.status === 'pending' ? Clock3 : CircleAlert;
                  return (
                    <li key={entry.id} data-status={entry.status}>
                      <Icon size={18} aria-hidden="true" />
                      <div>
                        <span>{entry.summary}</span>
                        <time dateTime={new Date(entry.at).toISOString()}>{new Date(entry.at).toLocaleString()}</time>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </dialog>
    </>
  );
}
