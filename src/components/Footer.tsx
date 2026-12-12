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

            <p className="rf-hook">
              Your exam. Your library. <span>Your edge.</span>
            </p>
            <p className="rf-about">
              LEO ERA connects you with the best faculties and independent
              educators, all in one fast, distraction-free space designed for
              competitive exams.
            </p>
          </div>

          {/* Faculties */}
          <nav className="rf-col" aria-label="Curated faculties">
            <h4 className="rf-h">Faculties</h4>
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
          <p>Designed by LEO FAMILY</p>
        </div>
      </div>
    </footer>
  );
};
