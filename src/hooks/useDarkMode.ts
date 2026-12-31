import { useEffect, useState } from 'react';

/** Dark mode: the class is set before paint by index.html (saved choice, else the OS setting). */
export const useDarkMode = () => {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  const toggle = () => {
    try { localStorage.setItem('theme', dark ? 'light' : 'dark'); } catch { /* storage blocked: the choice lasts until reload */ }
    setDark(!dark);
  };
  return [dark, toggle] as const;
};
