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
        className="flex items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--leo-accent)_48%,transparent)] bg-[var(--leo-panel)] p-2 text-[var(--leo-text)] transition-colors hover:border-[var(--leo-accent)] hover:text-[var(--leo-accent-soft)]"
        title="Change theme"
        aria-label="Change theme"
        aria-expanded={open}
      >
        <Palette className="w-4 h-4" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close theme menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 z-50 mt-2 w-44 rounded-xl border border-[color-mix(in_srgb,var(--leo-accent)_55%,transparent)] bg-[var(--leo-panel)] p-1.5 shadow-2xl sm:left-auto sm:right-0">
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => choose(t.id)}
                aria-pressed={theme === t.id}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-mono text-[var(--leo-text)] transition-colors hover:bg-[color-mix(in_srgb,var(--leo-accent)_12%,transparent)]"
              >
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.swatch }} />
                <span className="flex-1 text-left">{t.name}</span>
                {theme === t.id && <Check className="h-3.5 w-3.5" style={{ color: 'var(--leo-accent-soft)' }} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
