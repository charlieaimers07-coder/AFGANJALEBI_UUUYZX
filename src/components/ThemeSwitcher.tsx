import { useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { THEMES, ThemeId, applyTheme, getSavedTheme } from '../themes/themes';

export const ThemeSwitcher = () => {
  const [theme, setTheme] = useState<ThemeId>(getSavedTheme);
  const [open, setOpen] = useState(false);

  const choose = (id: ThemeId) => {
    applyTheme(id);
    setTheme(id);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="p-2 rounded-lg border border-orange-900/40 bg-zinc-950/80 text-zinc-400 hover:text-amber-300 hover:border-orange-600/50 transition-colors"
        title="Change theme"
        aria-label="Change theme"
        aria-expanded={open}
      >
        <Palette className="w-4 h-4" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="absolute left-0 sm:left-auto sm:right-0 z-50 mt-2 w-44 rounded-xl border border-orange-900/60 bg-zinc-950 p-1.5 shadow-2xl">
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => choose(t.id)}
                aria-pressed={theme === t.id}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-mono text-zinc-200 hover:bg-white/10"
              >
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.swatch }} />
                <span className="flex-1 text-left">{t.name}</span>
                {theme === t.id && <Check className="w-3.5 h-3.5 text-amber-400" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
