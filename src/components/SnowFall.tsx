import { useEffect, useMemo, useState, type CSSProperties } from 'react';

export const useIsWinter = () => {
  const [on, setOn] = useState(
    () => document.documentElement.dataset.theme === 'winter'
  );

  useEffect(() => {
    const el = document.documentElement;
    const check = () => setOn(el.dataset.theme === 'winter');
    const obs = new MutationObserver(check);
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    check();
    return () => obs.disconnect();
  }, []);

  return on;
};

export default function SnowFall({ count = 45 }: { count?: number }) {
  const on = useIsWinter();

  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 3 + Math.random() * 5,
        dur: 8 + Math.random() * 10,
        delay: -Math.random() * 15,
        drift: Math.random() * 80 - 40,
        opacity: 0.4 + Math.random() * 0.5,
      })),
    [count]
  );

  if (!on) return null;

  return (
    <div className="snow-layer" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="snowflake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
              '--drift': `${f.drift}px`,
              '--o': f.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
