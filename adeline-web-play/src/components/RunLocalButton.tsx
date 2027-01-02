import { Download, MonitorDown } from 'lucide-react';
import { useId } from 'react';

export default function RunLocalButton({ variant = 'toolbar' }: { variant?: 'toolbar' | 'hero' }) {
  const popoverId = useId();
  if (['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)) return null;

  const platform = navigator.userAgent;
  const isWindows = /Windows/i.test(platform);
  const isMac = /Macintosh|Mac OS X/i.test(platform);
  const setup = isWindows
    ? { file: '/run-adeline-local.bat', label: 'Download Windows setup' }
    : isMac
      ? { file: '/run-adeline-local-macos.zip', label: 'Download macOS setup' }
      : { file: '/run-adeline-local.sh', label: 'Download Linux setup' };

  if (variant === 'hero') {
    return (
      <a className="icon-btn run-local-trigger run-local-hero" href={setup.file} download aria-label={setup.label}>
        <MonitorDown size={19} />
        <span>Run locally</span>
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        className="icon-btn run-local-trigger"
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
          <p>Download the setup file, then double-click it to open Adeline on this computer.</p>
        </header>
        <a href={setup.file} download>
          <span>{setup.label}</span>
          <Download size={16} aria-hidden="true" />
        </a>
        <p className="run-local-note">Node.js is required. Your operating system may ask you to approve the first run.</p>
      </section>
    </>
  );
}
