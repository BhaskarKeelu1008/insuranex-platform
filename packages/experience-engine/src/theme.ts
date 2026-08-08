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
  return {
    '--inx-color-primary': theme.colors.primary,
    '--inx-color-secondary': theme.colors.secondary,
    '--inx-color-accent': theme.colors.accent,
    '--inx-color-background': theme.colors.background,
    '--inx-color-text': theme.colors.text,
    '--inx-font-family': theme.typography.fontFamily,
    '--inx-font-size': `${theme.typography.baseFontSize}px`,
    '--inx-radius': `${theme.shape.borderRadius}px`,
  };
}
