import { AlertCircle, ChevronLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { sendEmailSignInLink, signInWithGooglePopup } from '../lib/firebase';
import { toUserErrorMessage } from '../lib/friendlyError';
import GuestModal from './GuestModal';
import { M3Loader } from './M3';

const REPO_URL = 'https://github.com/sanketpadhyal/Adeline';
const DEV_URL = 'https://www.sanketpadhyal.site';

const SENT_TO_KEY = 'adeline_email_link_sent_to';

export default function AuthScreen({ onGuest }: { onGuest: () => void }) {
  const [sentTo, setSentTo] = useState<string | null>(() => localStorage.getItem(SENT_TO_KEY));
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleGoogle() {
    if (loading) return;
    setLoading(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setAuthError(toUserErrorMessage(err, 'Unable to sign in with Google right now.'));
    } finally {
      setLoading(false);
    }
  }

  async function sendLink(targetEmail: string) {
    setLoading(true);
    setAuthError(null);
    try {
      await sendEmailSignInLink(targetEmail);
      localStorage.setItem(SENT_TO_KEY, targetEmail);
      setSentTo(targetEmail);
    } catch (err) {
      setAuthError(toUserErrorMessage(err, 'Unable to send sign-in link right now.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const clean = email.trim();
    if (!clean) {
      setFieldError('Please enter your email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setFieldError('Please enter a valid email address.');
      return;
    }
    setFieldError(null);
    await sendLink(clean);
  }

  return (
    <div className="auth-screen">
      <div className="auth-topbar">
        <div className="brand-lockup">
          <img src="/icon.png" alt="Adeline" />
          <span>
            the <strong>adeline</strong>
          </span>
        </div>
        <div className="auth-topbar-actions">
          <a
            href={DEV_URL}
            target="_blank"
            rel="noreferrer"
            className="icon-btn"
            style={{ color: '#f5f5f7' }}
            aria-label="Developer website"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16zm2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z" />
            </svg>
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="icon-btn"
            style={{ color: '#f5f5f7' }}
            aria-label="Adeline GitHub repository"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
          </a>
        </div>
      </div>

      <div className="auth-split">
        <div className="auth-container">
        {sentTo ? (
          <div className="auth-form auth-inbox-enter" style={{ alignItems: 'center', textAlign: 'center', gap: 18 }}>
            <img src="/icon.png" alt="Adeline" className="auth-logo" style={{ marginBottom: 0 }} />
            <h1 className="auth-heading" style={{ marginBottom: 0 }}>
              Check your inbox
            </h1>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <p style={{ fontSize: 14.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                We sent a sign-in link to
              </p>
              <span
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  letterSpacing: '-0.01em',
                  color: 'var(--accent)',
                }}
              >
                {sentTo}
              </span>
              <p style={{ fontSize: 13.5, color: 'var(--subtle)', lineHeight: 1.4, marginTop: 2 }}>
                Open the link in your email to log in. Check your Spam folder if you don&apos;t see it.
              </p>
              <img
                src="/spam-hint.png"
                alt="Check Spam folder in Gmail"
                style={{
                  width: 170,
                  borderRadius: 12,
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  marginTop: 4,
                }}
              />
            </div>
            <button
              type="button"
              className="auth-continue-btn"
              onClick={() => void sendLink(sentTo)}
              disabled={loading}
            >
              {loading ? <M3Loader size={20} color="#000000" /> : 'Resend link'}
            </button>
            <button
              type="button"
              className="auth-apple-back"
              onClick={() => {
                localStorage.removeItem(SENT_TO_KEY);
                setSentTo(null);
                setAuthError(null);
              }}
            >
              <ChevronLeft size={15} />
              <span>Use another email</span>
            </button>
          </div>
        ) : (
          <>
            <img src="/icon.png" alt="Adeline" className="auth-logo" />
            <h1 className="auth-heading">Your free music app</h1>
            <p className="auth-sub">Sign in to sync your library across Android and Web</p>
            <form className="auth-form" onSubmit={(e) => void handleEmailSubmit(e)} noValidate>
            <div className="auth-field">
              <label htmlFor="auth-email" className="auth-label">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="name@domain.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                className={`auth-input ${fieldError ? 'error' : ''}`}
              />
              <div className={`collapse-wrap ${fieldError ? 'open' : ''}`}>
                <div className="collapse-inner">
                  <div className="auth-field-error">
                    <AlertCircle size={15} />
                    <span>{fieldError ?? '\u00A0'}</span>
                  </div>
                </div>
              </div>
            </div>

            <button type="submit" className="auth-continue-btn" disabled={loading}>
              {loading ? <M3Loader size={20} color="#000000" /> : 'Continue'}
            </button>
          </form>
          </>
        )}

        <div className={`collapse-wrap ${authError ? 'open' : ''}`} style={{ width: '100%' }}>
          <div className="collapse-inner">
            <p className="auth-error" style={{ marginTop: 12, textAlign: 'center' }}>
              {authError}
            </p>
          </div>
        </div>

        {!sentTo && (
          <>
            <div className="auth-or">or</div>

            <div className="auth-providers">
              <button
                type="button"
                className="auth-provider-btn"
                onClick={() => void handleGoogle()}
                disabled={loading}
              >
                <img src="/google-logo.png" alt="" className="auth-provider-icon" />
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                className="auth-provider-btn"
                onClick={() => setGuestModalOpen(true)}
                disabled={loading}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="auth-provider-icon"
                  fill="#CAC4D0"
                  aria-hidden="true"
                >
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 4c1.93 0 3.5 1.57 3.5 3.5S13.93 13 12 13s-3.5-1.57-3.5-3.5S10.07 6 12 6zm0 14c-2.03 0-4.43-.82-6.14-2.88a9.947 9.947 0 0 1 12.28 0C16.43 19.18 14.03 20 12 20z" />
                </svg>
                <span>Continue as Guest</span>
              </button>
            </div>
          </>
        )}
        </div>

        <aside className="auth-info-card">
          <div className="auth-info-badge">Open Source · MIT</div>
          <h2 className="auth-info-title">the adeline on GitHub</h2>
          <p className="auth-info-desc">
            Free, <span className="hl-lime">open-source music streaming</span> for{' '}
            <span className="hl-blue">Android and Web</span>. Sync your{' '}
            <span className="hl-purple">liked songs, listening history, and playlists</span>{' '}
            seamlessly across devices.
          </p>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="auth-info-link"
          >
            <span>github.com/sanketpadhyal/Adeline</span>
            <span>↗</span>
          </a>

          <div className="auth-info-divider" />

          <h3 className="auth-info-subtitle">Terms &amp; Conditions</h3>
          <ul className="auth-info-list">
            <li>
              For <span className="hl-amber">personal, non-commercial</span> listening only.
            </li>
            <li>
              Guest mode stores all data locally in your browser (<span className="hl-blue">IndexedDB</span>).
            </li>
            <li>
              Google or Email sign-in syncs your library via <span className="hl-purple">Firebase</span>.
            </li>
            <li>
              <span className="hl-lime">Zero ads, zero trackers</span>, and full source transparency.
            </li>
          </ul>
        </aside>
      </div>

      <GuestModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        onConfirm={() => {
          setGuestModalOpen(false);
          onGuest();
        }}
      />
    </div>
  );
}
