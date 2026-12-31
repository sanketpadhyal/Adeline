import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FaAndroid, FaApple, FaGithub, FaWindows } from 'react-icons/fa6';

type PromoKind = 'github' | 'android' | 'install';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'adeline_side_promo_dismissed';

function detectDesktopOs(): 'mac' | 'windows' | 'other' {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('mac')) return 'mac';
  if (ua.includes('win')) return 'windows';
  return 'other';
}

export default function SidePromoCard() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_KEY) === '1'
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHint, setInstallHint] = useState(false);

  const os = useMemo(() => detectDesktopOs(), []);
  const kind = useMemo<PromoKind>(() => {
    const pool: PromoKind[] = ['github', 'android', 'install'];
    return pool[Math.floor(Math.random() * pool.length)];
  }, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    if (dismissed) return;
    const delay = 4000 + Math.floor(Math.random() * 5000);
    const id = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(id);
  }, [dismissed]);

  if (dismissed || !visible) return null;

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  const handleInstall = async () => {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
      handleDismiss();
      return;
    }
    setInstallHint(true);
  };

  return (
    <div className="side-promo-card" role="complementary" aria-label="Suggestion">
      <button
        type="button"
        className="side-promo-close"
        aria-label="Close"
        onClick={handleDismiss}
      >
        <X size={14} />
      </button>

      <div className="side-promo-icons">
        <img src="/icon.png" alt="Adeline" className="side-promo-app-logo" />
        <span className="side-promo-badge">
          {kind === 'github' && <FaGithub size={15} />}
          {kind === 'android' && <FaAndroid size={15} color="#3ddc84" />}
          {kind === 'install' && os === 'mac' && <FaApple size={16} />}
          {kind === 'install' && os === 'windows' && <FaWindows size={14} color="#38bdf8" />}
          {kind === 'install' && os === 'other' && <FaApple size={15} />}
        </span>
      </div>

      {kind === 'github' && (
        <>
          <div className="side-promo-title">Loving the Adeline?</div>
          <div className="side-promo-text">
            Star our repository on GitHub to support open-source music.
          </div>
          <a
            href="https://github.com/sanketpadhyal/Adeline"
            target="_blank"
            rel="noreferrer"
            className="side-promo-btn"
          >
            Star on GitHub
          </a>
        </>
      )}

      {kind === 'android' && (
        <>
          <div className="side-promo-title">Try our Android app</div>
          <div className="side-promo-text">
            Listen offline with downloads and smooth background playback.
          </div>
          <a
            href="https://github.com/sanketpadhyal/Adeline/releases"
            target="_blank"
            rel="noreferrer"
            className="side-promo-btn"
          >
            Get Android APK
          </a>
        </>
      )}

      {kind === 'install' && (
        <>
          <div className="side-promo-title">
            Install on {os === 'mac' ? 'Mac' : os === 'windows' ? 'PC' : 'Desktop'}
          </div>
          <div className="side-promo-text">
            {installHint
              ? os === 'mac'
                ? 'Open browser menu and click Install App or Add to Dock.'
                : 'Open browser menu and click Install the adeline.'
              : `Run the adeline as a native app on your ${os === 'mac' ? 'Mac' : 'PC'}.`}
          </div>
          <button type="button" className="side-promo-btn" onClick={() => void handleInstall()}>
            Install app
          </button>
        </>
      )}
    </div>
  );
}
