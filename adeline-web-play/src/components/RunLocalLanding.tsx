import RunLocalButton from './RunLocalButton';
import { FaApple, FaLinux, FaWindows } from 'react-icons/fa';

const REPO_URL = 'https://github.com/sanketpadhyal/Adeline';

export default function RunLocalLanding() {
  return (
    <main className="auth-screen">
      <header className="auth-topbar">
        <div className="brand-lockup">
          <img src="/icon.png" alt="Adeline" />
          <span>the <strong>adeline</strong></span>
        </div>
        <div className="auth-topbar-actions">
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="icon-btn run-local-github" aria-label="Adeline GitHub repository">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
          </a>
        </div>
      </header>

      <div className="auth-split run-local-auth-split">
        <section className="auth-container run-local-auth-container">
          <img src="/icon.png" alt="Adeline" className="auth-logo" />
          <h1 className="auth-heading">Run Adeline locally</h1>
          <p className="auth-sub">Download the setup for your computer and follow the quick steps to open Adeline.</p>
          <RunLocalButton variant="hero" />
          <p className="auth-legal">Node.js is required. Follow the setup steps for your computer.</p>
        </section>

        <aside className="auth-info-card">
          <div className="auth-info-badge">QUICK SETUP</div>
          <h2 className="auth-info-title">Open Adeline on your computer</h2>
          <p className="auth-info-desc">Download the setup file above, then follow the steps for your operating system.</p>
          <div className="local-platform-list">
            <section className="local-platform-card">
              <FaWindows className="local-os-logo local-os-windows" size={24} aria-hidden="true" />
              <div>
                <h3>Windows</h3>
                <ol>
                  <li>Double-click the downloaded <code>.bat</code> file.</li>
                  <li>If SmartScreen appears, choose “More info”, then “Run anyway”.</li>
                </ol>
              </div>
            </section>
            <section className="local-platform-card">
              <FaApple className="local-os-logo local-os-apple" size={24} aria-hidden="true" />
              <div>
                <h3>macOS</h3>
                <ol>
                  <li>Double-click the downloaded ZIP to extract the setup file.</li>
                  <li>Control-click the extracted <code>.command</code> file and choose “Open”.</li>
                  <li>If blocked, open System Settings → Privacy &amp; Security → “Open Anyway”.</li>
                </ol>
              </div>
            </section>
            <section className="local-platform-card">
              <FaLinux className="local-os-logo local-os-linux" size={24} aria-hidden="true" />
              <div>
                <h3>Linux</h3>
                <ol>
                  <li>Allow the downloaded <code>.sh</code> file to run in its Properties.</li>
                  <li>Double-click it and choose “Run in Terminal”.</li>
                </ol>
              </div>
            </section>
          </div>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="auth-info-link">
            <span>github.com/sanketpadhyal/Adeline</span>
            <span>↗</span>
          </a>
        </aside>
      </div>
    </main>
  );
}
