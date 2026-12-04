import { useEffect, useState } from 'react';
import { Ban, Clock } from 'lucide-react';

export function SecurityBlockNotice({ blockedUntil, onClose }: { blockedUntil: string; onClose: () => void }) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const update = () => setRemaining(Math.max(0, new Date(blockedUntil).getTime() - Date.now()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [blockedUntil]);
  const total = Math.floor(remaining / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
    <section className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[var(--leo-panel)] p-7 text-center shadow-2xl">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10 text-red-300"><Ban size={27}/></div>
      <p className="font-mono text-[10px] tracking-[.25em] text-red-300">TEMPORARY SECURITY BLOCK</p>
      <h2 className="mt-2 font-cinzel text-2xl font-bold text-[var(--leo-text)]">Access temporarily paused</h2>
      <p className="mt-3 text-sm leading-6 text-[var(--leo-accent-soft)]">Lecture and PDF playback are unavailable until this temporary block expires.</p>
      <div className="my-5 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
        <div className="mb-2 flex items-center justify-center gap-2 text-xs text-red-300"><Clock size={14}/> TIME REMAINING</div>
        <p className="font-mono text-3xl font-bold tabular-nums text-[var(--leo-text)]">{days > 0 ? `${days}d ` : ''}{pad(hours)}:{pad(minutes)}:{pad(seconds)}</p>
        {remaining <= 0 && <p className="mt-2 text-xs text-emerald-300">The block has expired. Reload to check access.</p>}
      </div>
      <button onClick={onClose} className="rounded-xl border border-[var(--leo-accent)]/25 px-5 py-2.5 text-sm text-[var(--leo-text)]">Back to batch</button>
    </section>
  </div>;
}
