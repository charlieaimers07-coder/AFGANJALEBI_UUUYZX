export const THEMES = [
  { id: 'sunset', name: 'Sunset', swatch: '#f97316' },
  { id: 'ocean', name: 'Ocean', swatch: '#0ea5e9' },
  { id: 'emerald', name: 'Emerald', swatch: '#10b981' },
  { id: 'royal', name: 'Royal Purple', swatch: '#8b5cf6' },
  { id: 'blackmist', name: 'Black Mist', swatch: '#6b7280' },
  { id: 'barbie', name: 'Barbie Pink', swatch: '#e0218a' },
  { id: 'persian', name: 'Persian Blue', swatch: '#1c39bb' },
  { id: 'whitemist', name: 'White Mist', swatch: '#e2e8f0' },
  { id: 'winter', name: 'Winter Offer ❄️', swatch: '#7dd3fc' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

const STORAGE_KEY = 'LEO_theme';
const FORCED_KEY = 'LEO_forced_theme';

const toThemeId = (v: unknown): ThemeId | null =>
  THEMES.find((t) => t.id === v)?.id ?? null;

const readCachedForced = (): ThemeId | null => {
  try {
    return toThemeId(localStorage.getItem(FORCED_KEY));
  } catch {
    return null;
  }
};

let forcedTheme: ThemeId | null = readCachedForced();

export const getForcedTheme = () => forcedTheme;

export const getSavedTheme = (): ThemeId => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return THEMES.find((t) => t.id === saved)?.id ?? 'sunset';
  } catch {
    return 'sunset';
  }
};

export const applyTheme = (id: ThemeId) => {
  document.documentElement.dataset.theme = forcedTheme ?? id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage errors
  }
};

export const setForcedTheme = (id: unknown) => {
  forcedTheme = toThemeId(id);
  try {
    if (forcedTheme) localStorage.setItem(FORCED_KEY, forcedTheme);
    else localStorage.removeItem(FORCED_KEY);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.dataset.theme = forcedTheme ?? getSavedTheme();
  window.dispatchEvent(new Event('leo-theme-forced'));
};
