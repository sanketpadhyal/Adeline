import { useEffect, useMemo, useState } from 'react';
import { FaApple, FaWindows } from 'react-icons/fa6';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectDesktopOs(): 'mac' | 'windows' | 'other' {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('mac')) return 'mac';
  if (ua.includes('win')) return 'windows';
  return 'other';
}

export default function SidePromoCard() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHint, setInstallHint] = useState(false);
  const os = useMemo(() => detectDesktopOs(), []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstall = async () => {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
      return;
    }
    setInstallHint(true);
  };

  return (
    <div className="side-promo-card" role="complementary" aria-label="Install app">
      <div className="side-promo-icons">
        <img src="/icon.png" alt="Adeline" className="side-promo-app-logo" />
        <span className="side-promo-badge">
          {os === 'windows' ? <FaWindows size={14} color="#38bdf8" /> : <FaApple size={16} />}
        </span>
      </div>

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
        <img src="/ios-download.png" alt="" className="side-promo-btn-icon" />
        <span>Install app</span>
      </button>
    </div>
  );
}
