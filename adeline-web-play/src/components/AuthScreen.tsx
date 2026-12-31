import { useState } from 'react';
import { signInWithGooglePopup } from '../lib/firebase';

export default function AuthScreen({ onGuest }: { onGuest: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogle() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand-lockup">
          <img src="/icon.png" alt="Adeline" />
          <span>
            the <strong>adeline</strong>
          </span>
        </div>

        <img src="/sign-in-illustration.png" alt="Adeline music" className="auth-illustration" />

        <p className="auth-tagline">
          Your free music app. Stream seamlessly, sync your library with Android, and follow along with synced lyrics.
        </p>

        <div className="auth-actions">
          <button type="button" className="btn-primary" onClick={() => void handleGoogle()} disabled={loading}>
            <img src="/google-logo.png" alt="" style={{ width: 20, height: 20 }} />
            <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={onGuest} disabled={loading}>
            Continue as Guest
          </button>
        </div>

        {error && <p className="auth-error">{error}</p>}
      </div>
    </div>
  );
}
