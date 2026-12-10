import { Crown, Send, Sparkles } from 'lucide-react';
import { playClickSound } from '../utils/audioFeedback';
import './footer.css';

const FACULTIES = [{ name: 'INCREDIBLE ABHISHEK', href: '#/' }];

const RESOURCES = [
  'ACE DEFENCE',
  'CDS JOURNEY',
  'JOURNEY EXTRAORDINARY',
  'PARMAR ACADEMY',
];

export const Footer = () => {
  return (
    <footer className="rf">
      {/* Royal crest divider */}
      <div className="rf-crest-line" aria-hidden="true">
        <span className="rf-crest">
          <Crown />
        </span>
      </div>

      {/* Brand */}
      <div className="rf-brand">
        <div className="rf-logo">
          <img src="/logo.jpg" alt="LEO logo" />
        </div>

        <h3 className="rf-name">LEO ERA</h3>
        <p className="rf-tag">“Sabka Saath Sabka Vikas”</p>

        <a
          href="https://t.me/LeoEra_03"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => playClickSound()}
          className="rf-cta"
        >
          <Send />
          <span>Join Official Telegram Channel</span>
        </a>
      </div>

      {/* Columns */}
      <div className="rf-cols">
        <section className="rf-col">
          <h4 className="rf-h">
            <Sparkles />
            About The Era
          </h4>
          <p className="rf-p">
            LEO ERA is a study library built for competitive exam aspirants.
            Aggregating top faculties and independent educators under one
            ultra-fast interface.
          </p>
        </section>

        <section className="rf-col">
          <h4 className="rf-h">Curated Faculties</h4>
          <ul className="rf-list">
            {FACULTIES.map((f) => (
              <li key={f.name}>
                <a href={f.href}>{f.name}</a>
              </li>
            ))}
          </ul>
        </section>

        <section className="rf-col">
          <h4 className="rf-h">Study Resources</h4>
          <ul className="rf-list">
            {RESOURCES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      </div>

      {/* Copyright */}
      <div className="rf-bottom">
        <span>✦ © {new Date().getFullYear()} LEO ERA ✦</span>
        <span>ALL RIGHTS RESERVED • DESIGNED FOR STUDENTS &amp; ASPIRANTS</span>
      </div>
    </footer>
  );
};
