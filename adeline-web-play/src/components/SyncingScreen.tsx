import { useEffect, useState } from 'react';
import { useUserStore } from '../lib/userStore';

export default function SyncingScreen({
  photoURL,
  name,
  isGuest = false,
  onDone,
}: {
  photoURL: string | null;
  name: string | null;
  isGuest?: boolean;
  onDone: () => void;
}) {
  const userStore = useUserStore();
  const [progress, setProgress] = useState(8);

  const syncFinished =
    isGuest ||
    userStore.syncStatus === 'synced' ||
    userStore.syncStatus === 'failed' ||
    userStore.lastSyncedAt !== null;

  useEffect(() => {
    const id = setInterval(() => {
      setProgress((prev) => {
        if (syncFinished) {
          if (prev >= 100) return 100;
          return Math.min(100, prev + 8);
        }
        if (prev >= 86) return 86;
        return prev + (86 - prev) * 0.12;
      });
    }, 60);
    return () => clearInterval(id);
  }, [syncFinished]);

  const rounded = Math.round(progress);
  const ready = rounded >= 100;

  return (
    <div className="auth-screen">
      <div className="auth-container" style={{ gap: 20, textAlign: 'center' }}>
        <div
          style={{
            width: 108,
            height: 108,
            borderRadius: 999,
            padding: 4,
            background: ready
              ? 'linear-gradient(135deg, #b8f22e, #8fd400)'
              : 'rgba(184, 242, 46, 0.25)',
            transition: 'background 0.3s ease',
          }}
        >
          <img
            src={photoURL || '/guest-avatar.svg'}
            alt={name || 'Profile'}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/guest-avatar.svg';
            }}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 999,
              objectFit: 'cover',
              background: '#18181c',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 className="auth-heading" style={{ fontSize: 26, marginBottom: 0 }}>
            {ready
              ? isGuest
                ? 'Guest profile ready'
                : `Welcome${name ? `, ${name.split(' ')[0]}` : ''}`
              : isGuest
                ? 'Making your guest profile'
                : 'Setting up your profile'}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            {ready
              ? isGuest
                ? 'Your data will stay on this device.'
                : 'Your profile data is ready.'
              : isGuest
                ? 'Setting up local on-device storage for your good experience...'
                : 'Wait, fetching data of your profile for your good experience...'}
          </p>
        </div>

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              width: '100%',
              height: 6,
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.1)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${rounded}%`,
                height: '100%',
                borderRadius: 999,
                background: 'var(--accent)',
                transition: 'width 0.12s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--subtle)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span>{ready ? 'Complete' : isGuest ? 'Preparing local storage' : 'Syncing library'}</span>
            <span>{rounded}%</span>
          </div>
        </div>

        <div className={`collapse-wrap ${ready ? 'open' : ''}`} style={{ width: '100%' }}>
          <div className="collapse-inner" style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn-accent"
              style={{ padding: '0 36px', height: 46, fontSize: 15 }}
              onClick={onDone}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
