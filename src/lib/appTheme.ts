import type { AppThemeId } from '../types';

const STORAGE_KEY = 'ff_app_theme_v1';

const VALID_THEMES: AppThemeId[] = [
  'light-blue',
  'light-lavender',
  'light-mint',
  'dark-slate',
  'dark-indigo',
  'dark-forest',
];

export function loadAppTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) as AppThemeId | null;
    if (raw && VALID_THEMES.includes(raw)) return raw;
  } catch {
    // ignore storage access issues
  }
  return 'light-blue';
}

export function saveAppTheme(themeId: AppThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, themeId);
  } catch {
    // ignore storage quota errors
  }
  applyAppTheme(themeId);
}

export function applyAppTheme(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', themeId);
  document.documentElement.classList.toggle('dark', themeId.startsWith('dark-'));
}
