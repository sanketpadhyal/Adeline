import { AlertCircle, ArrowLeft, Github, Globe, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { sendEmailSignInLink, signInWithGooglePopup } from '../lib/firebase';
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
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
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
      setAuthError(err instanceof Error ? err.message : 'Failed to send sign-in link');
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
            aria-label="Developer website"
          >
            <Globe size={19} />
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="icon-btn"
            aria-label="Adeline GitHub repository"
          >
            <Github size={19} />
          </a>
        </div>
      </div>

      <div className="auth-container">
        {sentTo ? (
          <div className="auth-form auth-inbox-enter" style={{ alignItems: 'center', textAlign: 'center', gap: 18 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 999,
                background: 'rgba(184, 242, 46, 0.12)',
                border: '1px solid rgba(184, 242, 46, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MailCheck size={30} color="var(--accent)" />
            </div>
            <h1 className="auth-heading" style={{ marginBottom: 0 }}>
              Check your inbox
            </h1>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <p style={{ fontSize: 14.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                We sent a sign-in link to
              </p>
              <span
                style={{
                  fontSize: 14.5,
                  fontWeight: 700,
                  letterSpacing: '-0.01em',
                  color: 'var(--accent)',
                  background: 'rgba(184, 242, 46, 0.08)',
                  border: '1px solid rgba(184, 242, 46, 0.24)',
                  padding: '8px 16px',
                  borderRadius: 12,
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
              className="auth-back-email"
              style={{ alignSelf: 'center', marginTop: 2 }}
              onClick={() => {
                localStorage.removeItem(SENT_TO_KEY);
                setSentTo(null);
                setAuthError(null);
              }}
            >
              <ArrowLeft size={14} />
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
