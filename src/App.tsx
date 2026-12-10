import { useEffect, useState } from 'react';
import { useIsWinter } from './SnowFall';

const CLOSED_KEY = 'leo_festive_closed';
const pad = (n: number) => String(n).padStart(2, '0');

type Target = { label: string; at: Date } | null;

// December: Christmas tak countdown, phir New Year tak. Baaki mahino mein sirf greeting.
const getTarget = (now: Date): Target => {
  if (now.getMonth() !== 11) return null;
  const y = now.getFullYear();
  const xmas = new Date(y, 11, 25);
  if (now < xmas) return { label: 'Christmas', at: xmas };
  return { label: 'New Year', at: new Date(y + 1, 0, 1) };
};

export function FairyLights() {
  const on = useIsWinter();
  if (!on) return null;

  return (
    <ul className="fairy-lights" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => (
        <li key={i} style={{ animationDelay: `${(i * 0.37) % 3}s` }} />
      ))}
    </ul>
  );
}

export function FestiveBar() {
  const on = useIsWinter();
  const [now, setNow] = useState(() => new Date());
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(CLOSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [on]);

  if (!on || closed) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const target = getTarget(now);
  const diff = target ? Math.max(0, target.at.getTime() - now.getTime()) : 0;
  const parts = [
    { u: 'd', v: Math.floor(diff / 86400000) },
    { u: 'h', v: Math.floor(diff / 3600000) % 24 },
    { u: 'm', v: Math.floor(diff / 60000) % 60 },
    { u: 's', v: Math.floor(diff / 1000) % 60 },
  ];
  const year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();

  return (
    <section className="festive-bar page-in" role="status">
      <span className="festive-spark" aria-hidden="true">✦</span>

      <div className="festive-copy">
        <p className="festive-title">Merry Christmas &amp; Happy New Year</p>
        <p className="festive-sub">winter arc · {year} loading…</p>
      </div>

      {target && (
        <div className="festive-count" aria-label={`${target.label} countdown`}>
          <span className="festive-count-label">{target.label} in</span>
          {parts.map((p) => (
            <span key={p.u} className="festive-chip">
              <b>{pad(p.v)}</b>
              {p.u}
            </span>
          ))}
        </div>
      )}

      <button
        type="button"
        className="festive-close"
        onClick={close}
        aria-label="Close greeting"
      >
        ✕
      </button>
    </section>
  );
}
