import type { TenantTheme } from './types';

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_FONT = /^[a-zA-Z0-9\s,"'_-]+$/;

export class ThemeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ThemeValidationError';
  }
}

export const DEFAULT_THEME: TenantTheme = {
  colors: {
    primary: '#0f172a',
    secondary: '#334155',
    accent: '#0369a1',
    background: '#f8fafc',
    text: '#0f172a',
  },
  typography: {
    fontFamily: 'Segoe UI, system-ui, sans-serif',
    baseFontSize: 14,
  },
  shape: {
    borderRadius: 8,
  },
  styles: {
    buttonStyle: 'solid',
    headerStyle: 'solid',
    sidebarStyle: 'solid',
  },
  branding: {
    logoUrl: null,
    faviconUrl: null,
    loginBackgroundUrl: null,
  },
};

function assertHex(value: unknown, field: string): string {
  if (typeof value !== 'string' || !HEX.test(value)) {
    throw new ThemeValidationError(`Invalid color for ${field}`);
  }
  return value;
}

function assertSafeUrl(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') {
    throw new ThemeValidationError(`Invalid URL for ${field}`);
  }
  const lower = value.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:text/html')) {
    throw new ThemeValidationError(`Unsafe URL for ${field}`);
  }
  if (!(lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('/'))) {
    throw new ThemeValidationError(`URL scheme not allowed for ${field}`);
  }
  return value;
}

/**
 * Validate theme against an allowlisted schema.
 * Rejects arbitrary CSS/JS/HTML injection.
 */
export function validateTheme(input: unknown): TenantTheme {
  if (!input || typeof input !== 'object') {
    throw new ThemeValidationError('Theme must be an object');
  }
  const raw = input as Record<string, unknown>;
  const colors = (raw.colors ?? {}) as Record<string, unknown>;
  const typography = (raw.typography ?? {}) as Record<string, unknown>;
  const shape = (raw.shape ?? {}) as Record<string, unknown>;
  const styles = (raw.styles ?? {}) as Record<string, unknown>;
  const branding = (raw.branding ?? {}) as Record<string, unknown>;

  const fontFamily =
    typeof typography.fontFamily === 'string' && SAFE_FONT.test(typography.fontFamily)
      ? typography.fontFamily
      : DEFAULT_THEME.typography.fontFamily;

  const baseFontSize =
    typeof typography.baseFontSize === 'number' &&
    typography.baseFontSize >= 10 &&
    typography.baseFontSize <= 24
      ? typography.baseFontSize
      : DEFAULT_THEME.typography.baseFontSize;

  const borderRadius =
    typeof shape.borderRadius === 'number' && shape.borderRadius >= 0 && shape.borderRadius <= 32
      ? shape.borderRadius
      : DEFAULT_THEME.shape.borderRadius;

  const buttonStyle = ['solid', 'outline', 'soft'].includes(String(styles.buttonStyle))
    ? (styles.buttonStyle as TenantTheme['styles']['buttonStyle'])
    : DEFAULT_THEME.styles.buttonStyle;
  const headerStyle = ['solid', 'minimal'].includes(String(styles.headerStyle))
    ? (styles.headerStyle as TenantTheme['styles']['headerStyle'])
    : DEFAULT_THEME.styles.headerStyle;
  const sidebarStyle = ['solid', 'minimal'].includes(String(styles.sidebarStyle))
    ? (styles.sidebarStyle as TenantTheme['styles']['sidebarStyle'])
    : DEFAULT_THEME.styles.sidebarStyle;

  return {
    colors: {
      primary: assertHex(colors.primary ?? DEFAULT_THEME.colors.primary, 'colors.primary'),
      secondary: assertHex(colors.secondary ?? DEFAULT_THEME.colors.secondary, 'colors.secondary'),
      accent: assertHex(colors.accent ?? DEFAULT_THEME.colors.accent, 'colors.accent'),
      background: assertHex(colors.background ?? DEFAULT_THEME.colors.background, 'colors.background'),
      text: assertHex(colors.text ?? DEFAULT_THEME.colors.text, 'colors.text'),
    },
    typography: { fontFamily, baseFontSize },
    shape: { borderRadius },
    styles: { buttonStyle, headerStyle, sidebarStyle },
    branding: {
      logoUrl: assertSafeUrl(branding.logoUrl, 'branding.logoUrl'),
      faviconUrl: assertSafeUrl(branding.faviconUrl, 'branding.faviconUrl'),
      loginBackgroundUrl: assertSafeUrl(branding.loginBackgroundUrl, 'branding.loginBackgroundUrl'),
    },
  };
}

/** CSS custom properties for runtime theme application (no arbitrary CSS injection). */
export function themeToCssVariables(theme: TenantTheme): Record<string, string> {
  const surface = mixTowardWhite(theme.colors.background, 0.55) || '#ffffff';
  const muted = mixTowardWhite(theme.colors.text, 0.45) || '#64748b';
  const border = mixTowardWhite(theme.colors.text, 0.82) || '#e2e8f0';
  const onPrimary = contrastOn(theme.colors.primary);

  return {
    '--inx-color-primary': theme.colors.primary,
    '--inx-color-secondary': theme.colors.secondary,
    '--inx-color-accent': theme.colors.accent,
    '--inx-color-background': theme.colors.background,
    '--inx-color-surface': surface,
    '--inx-color-text': theme.colors.text,
    '--inx-color-muted': muted,
    '--inx-color-border': border,
    '--inx-color-on-primary': onPrimary,
    '--inx-color-danger': '#b91c1c',
    '--inx-color-danger-soft': '#fef2f2',
    '--inx-color-success': '#15803d',
    '--inx-color-success-soft': '#f0fdf4',
    '--inx-color-warning': '#a16207',
    '--inx-color-warning-soft': '#fefce8',
    '--inx-color-info': theme.colors.accent,
    '--inx-color-info-soft': mixTowardWhite(theme.colors.accent, 0.9) || '#eff6ff',
    '--inx-font-family': theme.typography.fontFamily,
    '--inx-font-size': `${theme.typography.baseFontSize}px`,
    '--inx-radius': `${theme.shape.borderRadius}px`,
    '--inx-radius-sm': `${Math.max(4, theme.shape.borderRadius - 2)}px`,
    '--inx-radius-lg': `${theme.shape.borderRadius + 4}px`,
    '--inx-shadow-sm': '0 1px 2px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.04)',
    '--inx-shadow-md': '0 4px 16px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.05)',
    '--inx-sidebar-width': '268px',
    '--inx-header-height': '58px',
    '--inx-color-purple': '#6d28d9',
    '--inx-color-purple-soft': '#f5f3ff',
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const raw = hex.replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (full.length !== 6) return null;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** Blend color toward white by amount (0–1). Deterministic, no CSS injection. */
function mixTowardWhite(hex: string, amount: number): string | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  return rgbToHex(
    rgb.r + (255 - rgb.r) * amount,
    rgb.g + (255 - rgb.g) * amount,
    rgb.b + (255 - rgb.b) * amount,
  );
}

function contrastOn(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#ffffff';
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.55 ? '#0f172a' : '#ffffff';
}
