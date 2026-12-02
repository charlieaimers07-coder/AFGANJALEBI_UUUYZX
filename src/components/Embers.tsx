// Floating sunset embers drawn behind the content.
const EMBERS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 73) % 100}%`,
  size: 3 + (i % 4) * 2,
  duration: 12 + (i % 6) * 3,
  delay: -((i * 1.7) % 14),
}));

export const Embers = () => (
  <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden z-0">
    {EMBERS.map((e, i) => (
      <span
        key={i}
        className="ember"
        style={{ left: e.left, width: e.size, height: e.size, animationDuration: `${e.duration}s`, animationDelay: `${e.delay}s` }}
      />
    ))}
  </div>
);
