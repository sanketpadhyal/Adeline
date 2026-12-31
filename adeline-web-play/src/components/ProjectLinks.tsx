import { FaGithub } from 'react-icons/fa6';
import { Code2, Globe } from 'lucide-react';
import { useId } from 'react';

const links = [
  { label: 'Sanket’s website', href: 'https://www.sanketpadhyal.site', icon: Globe },
  { label: 'GitHub profile', href: 'https://github.com/sanketpadhyal', icon: FaGithub },
  { label: 'Adeline repository', href: 'https://github.com/sanketpadhyal/Adeline', icon: Code2 },
];

export default function ProjectLinks() {
  const id = useId();

  return (
    <>
      <button type="button" className="icon-btn project-links-trigger" popoverTarget={id}
        aria-label="Open-source project links" title="Open-source project links">
        <FaGithub size={22} />
      </button>
      <section id={id} popover="auto" className="project-links-panel" aria-label="Open-source project links">
        <header>
          <h2>Adeline is open source</h2>
          <p>MIT-licensed</p>
        </header>
        {links.map(({ label, href, icon: Icon }) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">
            <span>{label}</span>
            <Icon size={16} aria-hidden="true" />
          </a>
        ))}
      </section>
    </>
  );
}
