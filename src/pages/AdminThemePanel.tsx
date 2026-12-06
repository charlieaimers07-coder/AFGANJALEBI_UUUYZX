import { useEffect, useState } from 'react';
import { Palette } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { THEMES, type ThemeId } from '../themes/themes';

type Props = {
  logAction: (action: string, targetUser?: string, targetBatch?: string, details?: Record<string, unknown>) => Promise<void>;
};

export function AdminThemePanel({ logAction }: Props) {
  const [selected, setSelected] = useState<ThemeId>('sunset');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('site_settings').select('forced_theme, force_active').eq('id', 1).maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setActive(!!data.force_active);
        if (THEMES.some((t) => t.id === data.forced_theme)) setSelected(data.forced_theme as ThemeId);
      });
  }, []);

  const save = async (patch: { forced_theme?: ThemeId; force_active: boolean }) => {
    setBusy(true); setError(''); setMessage('');
    const { error: e } = await supabase
      .from('site_settings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', 1);
    setBusy(false);
    if (e) { setError(e.message); return; }
    setActive(patch.force_active);
    await logAction(patch.force_active ? 'event_theme_enabled' : 'event_theme_reset', undefined, undefined, { theme: patch.forced_theme ?? null });
    setMessage(patch.force_active
      ? `${THEMES.find((t) => t.id === patch.forced_theme)?.name} theme sabhi users ke liye lag gayi.`
      : 'Normal mode wapas aa gaya. Users apni purani theme pe lautenge.');
  };

  return (
    <section className="space-y-5 rounded-2xl border border-orange-950 bg-[var(--leo-panel)] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-cinzel text-xl font-bold">Event Theme</h2>
          <p className="mt-1 text-sm text-orange-100/50">Special event pe ek theme sabhi users par laga do. Reset karte hi sab apni theme pe wapas.</p>
        </div>
        <span className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-wider ${active ? 'border-emerald-700 bg-emerald-950/40 text-emerald-300' : 'border-orange-900 text-orange-100/60'}`}>
          {active ? `ON · ${THEMES.find((t) => t.id === selected)?.name}` : 'OFF · NORMAL'}
        </span>
      </div>

      {message && <p className="rounded-xl border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-300">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {THEMES.map((t) => (
          <button key={t.id} type="button" onClick={() => setSelected(t.id)}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left text-sm ${selected === t.id ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-orange-950 text-orange-100/70'}`}>
            <span className="h-5 w-5 shrink-0 rounded-full border border-white/20" style={{ background: t.swatch }} />
            {t.name}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => void save({ forced_theme: selected, force_active: true })}
          className="flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[var(--leo-on-accent)] disabled:opacity-50">
          <Palette size={15} /> Apply to all users
        </button>
        <button disabled={busy || !active} onClick={() => void save({ force_active: false })}
          className="rounded-xl border border-orange-900 px-4 py-3 text-sm disabled:opacity-40">
          Reset to normal
        </button>
      </div>
    </section>
  );
}
