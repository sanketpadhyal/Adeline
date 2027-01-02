import { Check, Download, MonitorDown } from 'lucide-react';
import { useId, useState } from 'react';

export default function RunLocalButton({ variant = 'toolbar' }: { variant?: 'toolbar' | 'hero' }) {
  const popoverId = useId();
  const [copied, setCopied] = useState(false);
  if (['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)) return null;
  const isWindows = /Windows/i.test(navigator.userAgent);
  const script = isWindows ? '/run-adeline-local.ps1' : '/run-adeline-local.sh';
  const command = isWindows
    ? 'powershell -ExecutionPolicy Bypass -File "$HOME\\Downloads\\run-adeline-local.ps1"'
    : 'bash ~/Downloads/run-adeline-local.sh';

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={`icon-btn run-local-trigger ${variant === 'hero' ? 'run-local-hero' : ''}`}
        popoverTarget={popoverId}
        aria-label="Run Adeline locally"
        title="Run Adeline locally"
      >
        <MonitorDown size={19} />
        <span>Run locally</span>
      </button>
      <section id={popoverId} popover="auto" className="project-links-panel run-local-panel" aria-label="Run Adeline locally">
        <header>
          <h2>Run Adeline locally</h2>
          <p>Download setup, then run it to open the local copy.</p>
        </header>
        <a href={script} download>
          <span>{isWindows ? 'Download Windows setup' : 'Download macOS / Linux setup'}</span>
          <Download size={16} aria-hidden="true" />
        </a>
        <button type="button" className="run-local-copy" onClick={() => void copyCommand()}>
          <code>{command}</code>
          {copied ? <Check size={16} aria-hidden="true" /> : <span>Copy</span>}
        </button>
        <p className="run-local-note">Your browser will ask before running the downloaded setup.</p>
      </section>
    </>
  );
}
