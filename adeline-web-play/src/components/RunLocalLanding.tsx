import { ArrowDownToLine, Code2 } from 'lucide-react';
import RunLocalButton from './RunLocalButton';

export default function RunLocalLanding() {
  return (
    <main className="run-local-landing">
      <header className="run-local-brand">
        <img src="/icon.png" alt="" />
        <span>the <strong>adeline</strong></span>
      </header>
      <section className="run-local-card" aria-labelledby="run-local-title">
        <div className="run-local-mark"><ArrowDownToLine size={26} /></div>
        <p className="run-local-eyebrow">YOUR MUSIC, ON THIS DEVICE</p>
        <h1 id="run-local-title">Run Adeline locally</h1>
        <p className="run-local-description">Set up the web app on your computer and open it in your browser.</p>
        <RunLocalButton variant="hero" />
        <p className="run-local-requirement">Setup needs Node.js. Your browser will ask before it runs the downloaded setup.</p>
      </section>
      <a className="run-local-repository" href="https://github.com/sanketpadhyal/Adeline" target="_blank" rel="noopener noreferrer">
        <Code2 size={16} /> Open source on GitHub
      </a>
    </main>
  );
}
