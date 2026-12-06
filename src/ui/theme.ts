export type ThemeMode = 'system' | 'light' | 'oled';

const STORAGE_KEY = 'wortweg-theme';

export function resolveTheme(mode: ThemeMode): 'light' | 'oled' {
  if (mode === 'oled' || mode === 'light') return mode;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oled' : 'light';
}

/** Aplica o tema no documento, salva cache síncrono (evita flash na abertura) e ajusta theme-color. */
export function applyTheme(mode: ThemeMode): 'light' | 'oled' {
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  if (resolved === 'oled') root.setAttribute('data-theme', 'oled');
  else root.removeAttribute('data-theme');
  root.style.colorScheme = resolved === 'oled' ? 'dark' : 'light';

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'oled' ? '#000000' : '#f4f0e8');

  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // armazenamento local indisponível
  }
  return resolved;
}

export function readCachedTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'oled' || v === 'system') return v;
  } catch {
    // ignora
  }
  return 'system';
}
