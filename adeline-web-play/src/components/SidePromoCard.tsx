import { useRef, useState, useSyncExternalStore } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installEvent: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function updateInstallState() {
  listeners.forEach(listener => listener());
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installEvent = event as BeforeInstallPromptEvent;
});
window.addEventListener('appinstalled', () => {
  installed = true;
  installEvent = null;
  updateInstallState();
});

function isInstalled() {
  return installed || matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function installInstructions() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'Open Adeline in Safari. Tap Share, choose Add to Home Screen, then tap Add. Turn on Open as Web App if shown.';
  }
  if (/Android/.test(ua)) {
    return 'In Chrome, open the three-dot menu and choose Add to Home screen, then Install. If you see Create shortcut, you can add a launcher shortcut.';
  }
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) {
    return 'In Safari on macOS Sonoma or later, choose File → Add to Dock. On older macOS versions, open Adeline in Chrome and use its install menu.';
  }
  return 'In Chrome, open the three-dot menu and choose Cast, save, and share → Install page as app. In Edge, open the three-dot menu and choose Apps → Install this site as an app. If your browser has no install option, open this page in Chrome or Edge.';
}

export default function SidePromoCard({ compact = false }: { compact?: boolean }) {
  const alreadyInstalled = useSyncExternalStore(subscribe, isInstalled);
  const [prompting, setPrompting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  async function handleInstall() {
    const prompt = installEvent;
    if (prompt) {
      installEvent = null;
      setPrompting(true);
      try {
        await prompt.prompt();
        await prompt.userChoice;
        return;
      } catch {
      } finally {
        setPrompting(false);
      }
    }
    dialog.current?.showModal();
  }

  if (alreadyInstalled) return null;

  const button = (
    <button type="button" className={compact ? 'icon-btn' : 'side-promo-btn'}
      aria-label="Install app" title="Install app" disabled={prompting} onClick={() => void handleInstall()}>
      <Download size={compact ? 20 : 17} />
      {!compact && <span>Install app</span>}
    </button>
  );

  return (
    <>
      {compact ? <div className="compact-install">{button}</div> : (
        <aside className="side-promo-card" aria-label="Install app">
          <img src="/icon.png" alt="" className="side-promo-app-logo" />
          <div className="side-promo-title">Install Adeline</div>
          <div className="side-promo-text">Open Adeline from your desktop or Home Screen.</div>
          {button}
        </aside>
      )}
      <dialog ref={dialog} className="install-dialog" aria-label="Install Adeline">
        <form method="dialog">
          <button type="submit" className="icon-btn" aria-label="Close"><X size={20} /></button>
        </form>
        <h2>Install Adeline</h2>
        <p>{installInstructions()}</p>
      </dialog>
    </>
  );
}
