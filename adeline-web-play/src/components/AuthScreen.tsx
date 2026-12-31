import { AlertCircle, ArrowLeft, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { signInWithEmail, signInWithGooglePopup, signUpWithEmail } from '../lib/firebase';

export default function AuthScreen({ onGuest }: { onGuest: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);

    if (step === 'email') {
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
      setStep('password');
      return;
    }

    if (password.length < 6) {
      setFieldError('Password must be at least 6 characters.');
      return;
    }

    setFieldError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-container">
        <img src="/icon.png" alt="Adeline" className="auth-logo" />
        <h1 className="auth-heading">{mode === 'login' ? 'Welcome back' : 'Sign up for Adeline'}</h1>

        <form className="auth-form" onSubmit={(e) => void handleEmailSubmit(e)} noValidate>
          {step === 'email' ? (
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
              {fieldError && (
                <div className="auth-field-error">
                  <AlertCircle size={15} />
                  <span>{fieldError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-field">
              <button
                type="button"
                className="auth-back-email"
                onClick={() => {
                  setStep('email');
                  setPassword('');
                  setFieldError(null);
                  setAuthError(null);
                }}
              >
                <ArrowLeft size={14} />
                <span>{email.trim()}</span>
              </button>
              <label htmlFor="auth-password" className="auth-label">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'Create a password (min 6 chars)'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                autoFocus
                className={`auth-input ${fieldError ? 'error' : ''}`}
              />
              {fieldError && (
                <div className="auth-field-error">
                  <AlertCircle size={15} />
                  <span>{fieldError}</span>
                </div>
              )}
            </div>
          )}

          <button type="submit" className="auth-continue-btn" disabled={loading}>
            {loading ? 'Please wait...' : step === 'email' ? 'Continue' : mode === 'login' ? 'Log In' : 'Create Account'}
          </button>
        </form>

        {authError && <p className="auth-error">{authError}</p>}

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
            onClick={onGuest}
            disabled={loading}
          >
            <UserRound size={19} className="auth-provider-icon" />
            <span>Continue as Guest</span>
          </button>
        </div>

        <div className="auth-switch">
          <span className="auth-switch-muted">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
          </span>
          <button
            type="button"
            className="auth-switch-link"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setStep('email');
              setPassword('');
              setFieldError(null);
              setAuthError(null);
            }}
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </button>
        </div>

        <p className="auth-legal">
          the adeline · Sync your music library across Android and Web.
        </p>
      </div>
    </div>
  );
}
