import {
  PLATFORM_DEFAULT_LOCALE,
  type CurrencyPresentation,
  type DateFormatConfig,
  type ExperienceContext,
  type NumberFormatConfig,
  type TenantTheme,
} from './types';
import { DEFAULT_THEME } from './theme';
import { resolveLocale } from './locale';
import { DEFAULT_CURRENCY_USD } from './format';

export type BuildExperienceContextInput = {
  tenantId: string;
  userPreferredLocale?: string | null;
  tenantDefaultLocale: string;
  supportedLocales: string[];
  timezone: string;
  currency?: CurrencyPresentation;
  numberFormat?: NumberFormatConfig;
  dateFormat?: DateFormatConfig;
  theme?: TenantTheme;
  acceptLanguage?: string | null;
  allowAcceptLanguage?: boolean;
};

export function buildExperienceContext(input: BuildExperienceContextInput): ExperienceContext {
  const locale = resolveLocale({
    userPreferredLocale: input.userPreferredLocale,
    tenantDefaultLocale: input.tenantDefaultLocale,
    supportedLocales: input.supportedLocales,
    acceptLanguage: input.acceptLanguage,
    allowAcceptLanguage: input.allowAcceptLanguage ?? false,
    platformDefaultLocale: PLATFORM_DEFAULT_LOCALE,
  });

  return {
    tenantId: input.tenantId,
    locale,
    supportedLocales: input.supportedLocales,
    defaultLocale: input.tenantDefaultLocale,
    timezone: input.timezone || 'UTC',
    currency: input.currency ?? DEFAULT_CURRENCY_USD,
    numberFormat: input.numberFormat ?? {
      decimalSeparator: '.',
      thousandSeparator: ',',
    },
    dateFormat: input.dateFormat ?? { dateStyle: 'short', timeStyle: 'short' },
    theme: input.theme ?? DEFAULT_THEME,
  };
}
