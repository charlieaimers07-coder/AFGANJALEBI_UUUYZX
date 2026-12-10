import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useIsWinter } from './SnowFall';
import './festive.css';

const CLOSED_KEY = 'leo_festive_closed';

const TAGLINES = [
  'winter arc: on ❄️',
  '2027 loading…',
  'consistency > motivation',
  'aapka rank, aapka saal',
  'study hard, glow harder ✨',
];

const CONFETTI = ['#f5d98b', '#b4234a', '#a5d8ff', '#ffffff', '#34d399'];

const pad = (n: number) => String(n).padStart(2, '0');

type Target = { label: string; start: Date; at: Date } | null;

// December: Christmas tak countdown, phir New Year tak. Baaki mahino mein sirf greeting.
const getTarget = (now: Date): Target => {
  if (now.getMonth() !== 11) return null;
  const y = now.getFullYear();
  const xmas = new Date(y, 11, 25);
  if (now < xmas) return { label: 'Christmas', start: new Date(y, 11, 1), at: xmas };
  return { label: 'New Year', start: xmas, at: new Date(y + 1, 0, 1) };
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

function Tree() {
  return (
    <svg viewBox="0 0 64 82" aria-hidden="true">
      <defs>
        <linearGradient id="fxTreeG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <rect x="28" y="72" width="8" height="9" rx="1.5" fill="#8a5a2b" />
      <polygon points="32,40 54,72 10,72" fill="url(#fxTreeG)" />
      <polygon points="32,24 50,52 14,52" fill="url(#fxTreeG)" />
      <polygon points="32,10 45,34 19,34" fill="url(#fxTreeG)" />
      <polygon
        points="32,0 34.2,5.6 40,6.2 35.6,10 37,15.8 32,12.8 27,15.8 28.4,10 24,6.2 29.8,5.6"
        fill="#f5d98b"
      />
      <circle className="fx-orn" cx="27" cy="28" r="2.4" fill="#b4234a" />
      <circle className="fx-orn" cx="37" cy="40" r="2.4" fill="#f5d98b" />
      <circle className="fx-orn" cx="24" cy="48" r="2.4" fill="#a5d8ff" />
      <circle className="fx-orn" cx="40" cy="60" r="2.6" fill="#b4234a" />
      <circle className="fx-orn" cx="29" cy="64" r="2.4" fill="#f5d98b" />
      <circle className="fx-orn" cx="19" cy="66" r="2.2" fill="#a5d8ff" />
    </svg>
  );
}

type Pop = { id: number; dx: number; dy: number; r: number; c: string };

export function FestiveBar() {
  const on = useIsWinter();
  const [now, setNow] = useState(() => new Date());
  const [tag, setTag] = useState(0);
  const [pops, setPops] = useState<Pop[]>([]);
  const popTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(CLOSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!on) return;
    const clock = setInterval(() => setNow(new Date()), 1000);
    const tagger = setInterval(() => setTag((t) => (t + 1) % TAGLINES.length), 3500);
    return () => {
      clearInterval(clock);
      clearInterval(tagger);
    };
  }, [on]);

  useEffect(
    () => () => {
      if (popTimer.current) clearTimeout(popTimer.current);
    },
    []
  );

  if (!on || closed) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const burst = () => {
    const stamp = Date.now();
    setPops(
      Array.from({ length: 22 }, (_, i) => {
        const angle = Math.random() * Math.PI * 2;
        const dist = 40 + Math.random() * 70;
        return {
          id: stamp + i,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 20,
          r: Math.random() * 360,
          c: CONFETTI[i % CONFETTI.length],
        };
      })
    );
    if (popTimer.current) clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setPops([]), 1100);
  };

  const target = getTarget(now);
  const diff = target ? Math.max(0, target.at.getTime() - now.getTime()) : 0;
  const parts = [
    { u: 'days', v: Math.floor(diff / 86400000) },
    { u: 'hrs', v: Math.floor(diff / 3600000) % 24 },
    { u: 'min', v: Math.floor(diff / 60000) % 60 },
    { u: 'sec', v: Math.floor(diff / 1000) % 60 },
  ];
  const pct = target
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((now.getTime() - target.start.getTime()) /
              (target.at.getTime() - target.start.getTime())) *
              100
          )
        )
      )
    : 0;
  const year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();

  return (
    <section className="fx-card" role="status" aria-label="Merry Christmas and Happy New Year">
      <span className="fx-star fx-star--a" aria-hidden="true">✦</span>
      <span className="fx-star fx-star--b" aria-hidden="true">✦</span>
      <span className="fx-star fx-star--c" aria-hidden="true">✦</span>

      <button type="button" className="fx-tree" onClick={burst} aria-label="Celebrate">
        <Tree />
        {pops.map((p) => (
          <span
            key={p.id}
            className="fx-pop"
            style={
              {
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                '--r': `${p.r}deg`,
                '--c': p.c,
              } as CSSProperties
            }
          />
        ))}
      </button>

      <div className="fx-copy">
        <p className="fx-eyebrow">
          Season&apos;s greetings · {year - 1} ✦ {year}
        </p>
        <h2 className="fx-title">Merry Christmas</h2>
        <p className="fx-sub">
          &amp; Happy New Year <em>{year}</em>
        </p>
        <p key={tag} className="fx-tagline">
          {TAGLINES[tag]}
        </p>
      </div>

      {target && (
        <div className="fx-side">
          <p className="fx-count-label">{target.label} in</p>
          <div className="fx-count">
            {parts.map((p) => (
              <div key={p.u} className={`fx-tile${p.u === 'sec' ? ' fx-tile--sec' : ''}`}>
                <b>{pad(p.v)}</b>
                <small>{p.u}</small>
              </div>
            ))}
          </div>
          <div
            className="fx-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={`${target.label} progress`}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="fx-progress-text">
            {target.label} loading… {pct}%
          </p>
        </div>
      )}

      <button type="button" className="fx-close" onClick={close} aria-label="Close greeting">
        ✕
      </button>
    </section>
  );
}

// Footer ko bina chhue winter look deta hai: snow cap + starry aurora + scrolling ticker.
export function FestiveFooter({ children }: { children: ReactNode }) {
  const on = useIsWinter();
  if (!on) return <>{children}</>;

  const now = new Date();
  const year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
  const items = [
    'Merry Christmas',
    `Happy New Year ${year}`,
    'Winter arc: on',
    'Consistency > motivation',
    'Aapka rank, aapka saal',
  ];

  return (
    <div className="fxf">
      <div className="fxf-cap" aria-hidden="true" />
      <div className="fxf-body">{children}</div>
      <div className="fxf-ticker" aria-hidden="true">
        <div className="fxf-track">
          {Array.from({ length: 6 }, (_, k) =>
            items.map((t) => <span key={`${k}-${t}`}>✦ {t}</span>)
          )}
        </div>
      </div>
    </div>
  );
}
