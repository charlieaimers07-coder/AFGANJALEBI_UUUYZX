import { ArrowUpRight, Send } from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';
import './footer.css';

const FACULTIES = [{ name: 'Incredible Abhishek', href: '#/' }];

const RESOURCES = [
  'Ace Defence',
  'CDS Journey',
  'Journey Extraordinary',
  'Parmar Academy',
];

export const Footer = () => {
  return (
    <footer className="rf">
      <div className="rf-inner">
        <div className="rf-grid">
          {/* Brand */}
          <div className="rf-brand">
            <div className="rf-id">
              <img src="/logo.jpg" alt="LEO logo" className="rf-logo" />
              <div>
                <h3 className="rf-name">LEO ERA</h3>
                <p className="rf-tag">“Sabka Saath Sabka Vikas”</p>
              </div>
            </div>

            <p className="rf-about">
              LEO ERA is a study library built for competitive exam aspirants.
              Aggregating top faculties and independent educators under one
              ultra-fast interface.
            </p>
          </div>

          {/* Faculties */}
          <nav className="rf-col" aria-label="Curated faculties">
            <h4 className="rf-h">Curated Faculties</h4>
            <ul className="rf-list">
              {FACULTIES.map((f) => (
                <li key={f.name}>
                  <a href={f.href}>{f.name}</a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Resources */}
          <div className="rf-col">
            <h4 className="rf-h">Study Resources</h4>
            <ul className="rf-list">
              {RESOURCES.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          {/* Community */}
          <div className="rf-col rf-community">
            <h4 className="rf-h">Community</h4>
            <p className="rf-note">Join our official channel for updates.</p>
            <a
              href="https://t.me/LeoEra_03"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => playClickSound()}
              className="rf-btn"
            >
              <Send />
              <span>Join Official Telegram Channel</span>
              <ArrowUpRight />
            </a>
          </div>
        </div>

        {/* Copyright */}
        <div className="rf-bottom">
          <p>© {new Date().getFullYear()} LEO ERA. All rights reserved.</p>
          <p>Designed for students &amp; aspirants</p>
        </div>
      </div>
    </footer>
  );
};
