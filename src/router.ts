import { useEffect, useState } from 'react';

// Tiny hash router: URLs look like  https://site.com/#/world/parmar
// No extra dependency, and refresh / deep links work on any static host (Vercel, Netlify...).
const read = () => {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  return raw.startsWith('/') ? raw : '/' + raw;
};

export const useHashRoute = () => {
  const [path, setPath] = useState(read());

  useEffect(() => {
    const onChange = () => {
      setPath(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return path;
};

export const navigate = (path: string) => {
  window.location.hash = path;
};
