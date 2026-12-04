export const THEMES = [
  { id: 'sunset', name: 'Sunset', swatch: '#f97316' },
  { id: 'ocean', name: 'Ocean', swatch: '#0ea5e9' },
  { id: 'emerald', name: 'Emerald', swatch: '#10b981' },
  { id: 'royal', name: 'Royal Purple', swatch: '#8b5cf6' },
  { id: 'blackmist', name: 'Black Mist', swatch: '#6b7280' },
  { id: 'barbie', name: 'Barbie Pink', swatch: '#e0218a' },
  { id: 'persian', name: 'Persian Blue', swatch: '#1c39bb' },
  { id: 'whitemist', name: 'White Mist', swatch: '#e2e8f0' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

const STORAGE_KEY = 'LEO_theme';

export const getSavedTheme = (): ThemeId => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return THEMES.find((t) => t.id === saved)?.id ?? 'sunset';
  } catch {
    return 'sunset';
  }
};

export const applyTheme = (id: ThemeId) => {
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage errors
  }
};
