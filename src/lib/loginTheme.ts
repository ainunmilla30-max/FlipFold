import type { LogoAnimationStyle } from '../types';
import { LOGIN_BG_PRESETS } from '../types';

export interface LoginTheme {
  customLogoUrl: string;
  loginBackgroundUrl: string;
  logoAnimation: LogoAnimationStyle;
}

const STORAGE_KEY = 'ff_login_theme_v1';

export const DEFAULT_LOGIN_THEME: LoginTheme = {
  customLogoUrl: '',
  loginBackgroundUrl: LOGIN_BG_PRESETS[0].url,
  logoAnimation: 'float',
};

export function loadLoginTheme(): LoginTheme {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOGIN_THEME;
    const parsed = JSON.parse(raw) as Partial<LoginTheme>;
    return {
      customLogoUrl: typeof parsed.customLogoUrl === 'string' ? parsed.customLogoUrl : '',
      loginBackgroundUrl:
        typeof parsed.loginBackgroundUrl === 'string' && parsed.loginBackgroundUrl.trim()
          ? parsed.loginBackgroundUrl
          : DEFAULT_LOGIN_THEME.loginBackgroundUrl,
      logoAnimation:
        parsed.logoAnimation && ['float', 'ripple', 'orbit', 'flip', 'breathe'].includes(parsed.logoAnimation)
          ? parsed.logoAnimation
          : 'float',
    };
  } catch {
    return DEFAULT_LOGIN_THEME;
  }
}

export function saveLoginTheme(theme: LoginTheme): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage quota errors gracefully
  }
}
