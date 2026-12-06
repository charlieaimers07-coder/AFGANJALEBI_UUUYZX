import { useState } from 'react';
import { useIsWinter } from './SnowFall';

const CLOSED_KEY = 'leo_festive_closed';

export default function FestiveGreeting() {
  const on = useIsWinter();
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(CLOSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!on) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <>
      <ul className="xmas-lights" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <li key={i} style={{ animationDelay: `${(i % 5) * 0.4}s` }} />
        ))}
      </ul>

      {!closed && (
        <div className="festive-pill page-in" role="status">
          <span>🎄 Merry Christmas &amp; Happy New Year 2027 ✨</span>
          <button type="button" onClick={close} aria-label="Close greeting">
            ✕
          </button>
        </div>
      )}
    </>
  );
}
