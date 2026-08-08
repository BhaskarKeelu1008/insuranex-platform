/** Platform default when tenant/user preferences are absent. */
export const PLATFORM_DEFAULT_LOCALE = 'en-US';

export type LocaleCode = string;

export type CurrencyPresentation = {
  currencyCode: string;
  symbol: string;
  decimalPlaces: number;
  decimalSeparator: string;
  thousandSeparator: string;
  /** 'before' | 'after' relative to the amount */
  position: 'before' | 'after';
  roundingMode: 'half-up' | 'half-even' | 'floor' | 'ceil';
};

export type NumberFormatConfig = {
  decimalSeparator: string;
  thousandSeparator: string;
  decimalPlaces?: number;
};

export type DateFormatConfig = {
  /** Intl-friendly pattern hint; formatting uses locale when pattern is 'locale'. */
  dateStyle: 'short' | 'medium' | 'long' | 'full' | 'locale';
  timeStyle?: 'short' | 'medium' | 'long' | 'full';
};

export type ThemeColors = {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  text: string;
};

export type ThemeTypography = {
  fontFamily: string;
  baseFontSize: number;
};

export type ThemeShape = {
  borderRadius: number;
};

export type ThemeStyles = {
  buttonStyle: 'solid' | 'outline' | 'soft';
  headerStyle: 'solid' | 'minimal';
  sidebarStyle: 'solid' | 'minimal';
};

export type BrandingAssets = {
  /** URL or storage key — never large binaries in DB. */
  logoUrl: string | null;
  faviconUrl: string | null;
  loginBackgroundUrl: string | null;
};

export type TenantTheme = {
  colors: ThemeColors;
  typography: ThemeTypography;
  shape: ThemeShape;
  styles: ThemeStyles;
  branding: BrandingAssets;
};

export type ExperienceContext = {
  tenantId: string;
  locale: LocaleCode;
  supportedLocales: LocaleCode[];
  defaultLocale: LocaleCode;
  timezone: string;
  currency: CurrencyPresentation;
  numberFormat: NumberFormatConfig;
  dateFormat: DateFormatConfig;
  theme: TenantTheme;
};

export type LocaleResolutionInput = {
  userPreferredLocale?: string | null;
  tenantDefaultLocale: string;
  supportedLocales: string[];
  /** Optional Accept-Language when policy allows header influence. */
  acceptLanguage?: string | null;
  /** When false (default), Accept-Language is ignored for resolution. */
  allowAcceptLanguage?: boolean;
  platformDefaultLocale?: string;
};

export type TranslationCatalog = Record<string, Record<string, string>>;

export type TranslateOptions = {
  key: string;
  locale: string;
  variables?: Record<string, string | number>;
  catalog: TranslationCatalog;
  tenantDefaultLocale: string;
  platformDefaultLocale?: string;
};
