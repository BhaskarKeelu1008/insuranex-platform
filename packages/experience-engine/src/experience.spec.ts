import { describe, expect, it } from 'vitest';

import { resolveLocale } from './locale';
import { translate, buildCatalog } from './translate';
import { formatCurrency, formatDate, formatNumber } from './format';
import { validateTheme, ThemeValidationError } from './theme';
import { DEFAULT_CURRENCY_USD, DEFAULT_CURRENCY_VND } from './format';
import { buildExperienceContext } from './context';
import { buildPlatformMessageRows, PLATFORM_MESSAGE_KEYS } from './catalog/platform-messages';
import { CURRENCY_PRESETS, resolveCurrencyPreset } from './currency-presets';
import { MESSAGE_KEYS } from './message-codes';

describe('resolveLocale', () => {
  it('prefers user locale when supported', () => {
    expect(
      resolveLocale({
        userPreferredLocale: 'vi-VN',
        tenantDefaultLocale: 'en-US',
        supportedLocales: ['en-US', 'vi-VN', 'zh-CN'],
      }),
    ).toBe('vi-VN');
  });

  it('falls back to tenant default when user has no preference', () => {
    expect(
      resolveLocale({
        tenantDefaultLocale: 'vi-VN',
        supportedLocales: ['en-US', 'vi-VN'],
      }),
    ).toBe('vi-VN');
  });

  it('falls back when requested locale unsupported', () => {
    expect(
      resolveLocale({
        userPreferredLocale: 'fr-FR',
        tenantDefaultLocale: 'en-US',
        supportedLocales: ['en-US', 'vi-VN', 'zh-CN'],
      }),
    ).toBe('en-US');
  });

  it('never returns unsupported locale', () => {
    const result = resolveLocale({
      userPreferredLocale: 'fr-FR',
      tenantDefaultLocale: 'de-DE',
      supportedLocales: ['en-US', 'vi-VN'],
      platformDefaultLocale: 'zh-CN',
    });
    expect(['en-US', 'vi-VN']).toContain(result);
  });

  it('supports Hindi when tenant enables it', () => {
    expect(
      resolveLocale({
        userPreferredLocale: 'hi-IN',
        tenantDefaultLocale: 'en-US',
        supportedLocales: ['en-US', 'hi-IN'],
      }),
    ).toBe('hi-IN');
  });
});

describe('translate', () => {
  const catalog = buildCatalog([
    { locale: 'en-US', key: 'validation.required', value: '{field} is required' },
    { locale: 'vi-VN', key: 'validation.required', value: '{field} là bắt buộc' },
    { locale: 'hi-IN', key: 'validation.required', value: '{field} आवश्यक है' },
    { locale: 'en-US', key: 'resource.notFound', value: 'Resource not found' },
    { locale: 'en-US', key: 'field.example.customer.name.label', value: 'Customer Name' },
    { locale: 'hi-IN', key: 'field.example.customer.name.label', value: 'ग्राहक का नाम' },
    { locale: 'en-US', key: 'nav.dashboard', value: 'Dashboard' },
    { locale: 'hi-IN', key: 'nav.dashboard', value: 'डैशबोर्ड' },
  ]);

  it('translates with variables', () => {
    expect(
      translate({
        key: 'validation.required',
        locale: 'vi-VN',
        variables: { field: 'customer.name' },
        catalog,
        tenantDefaultLocale: 'en-US',
      }),
    ).toBe('customer.name là bắt buộc');
  });

  it('falls back to tenant then platform then key', () => {
    expect(
      translate({
        key: 'resource.notFound',
        locale: 'zh-CN',
        catalog,
        tenantDefaultLocale: 'en-US',
      }),
    ).toBe('Resource not found');

    expect(
      translate({
        key: 'missing.key',
        locale: 'vi-VN',
        catalog,
        tenantDefaultLocale: 'en-US',
      }),
    ).toBe('missing.key');
  });

  it('localizes field labels and dashboard keys in Hindi', () => {
    expect(
      translate({
        key: 'field.example.customer.name.label',
        locale: 'hi-IN',
        catalog,
        tenantDefaultLocale: 'en-US',
      }),
    ).toBe('ग्राहक का नाम');
    expect(
      translate({
        key: 'nav.dashboard',
        locale: 'hi-IN',
        catalog,
        tenantDefaultLocale: 'en-US',
      }),
    ).toBe('डैशबोर्ड');
  });
});

describe('formatting', () => {
  it('formats numbers and currency without mutating canonical value', () => {
    const value = 1000000.5;
    expect(formatNumber(value, 'en-US')).toContain('1');
    expect(formatCurrency(value, 'en-US', DEFAULT_CURRENCY_USD)).toContain('$');
    expect(formatCurrency(1_000_000, 'vi-VN', DEFAULT_CURRENCY_VND)).toContain('₫');
    expect(value).toBe(1000000.5);
  });

  it('formats locale + currency combinations', () => {
    expect(formatCurrency(100000, 'en-US', CURRENCY_PRESETS.USD!)).toContain('$');
    expect(formatCurrency(100000, 'en-US', CURRENCY_PRESETS.INR!)).toContain('₹');
    expect(formatCurrency(100000, 'vi-VN', CURRENCY_PRESETS.VND!)).toContain('₫');
    expect(formatCurrency(100000, 'zh-CN', CURRENCY_PRESETS.CNY!)).toContain('¥');
    expect(formatCurrency(100000, 'hi-IN', CURRENCY_PRESETS.INR!)).toContain('₹');
  });

  it('formats dates in timezone', () => {
    const iso = '2026-12-31T12:00:00.000Z';
    const formatted = formatDate(iso, 'en-US', 'UTC');
    expect(formatted.length).toBeGreaterThan(0);
    expect(formatDate(iso, 'hi-IN', 'Asia/Kolkata')).not.toEqual('');
  });

  it('resolveCurrencyPreset returns configured presentation', () => {
    expect(resolveCurrencyPreset('VND').symbol).toBe('₫');
    expect(resolveCurrencyPreset('UNKNOWN').currencyCode).toBe('UNKNOWN');
  });
});

describe('platform message catalog', () => {
  it('includes Hindi rows for major Admin Studio keys', () => {
    const rows = buildPlatformMessageRows();
    const hindi = rows.filter((r) => r.locale === 'hi-IN');
    expect(hindi.length).toBe(PLATFORM_MESSAGE_KEYS.length);
    expect(hindi.some((r) => r.key === 'nav.dashboard' && r.value.includes('डैशबोर्ड'))).toBe(true);
    expect(hindi.some((r) => r.key === 'users.title')).toBe(true);
    expect(MESSAGE_KEYS.USER_CREATED).toBe('user.created');
    expect(rows.some((r) => r.locale === 'hi-IN' && r.key === 'user.created')).toBe(true);
  });
});

describe('theme', () => {
  it('rejects unsafe urls and invalid colors', () => {
    expect(() =>
      validateTheme({
        colors: { primary: 'red' },
      }),
    ).toThrow(ThemeValidationError);

    expect(() =>
      validateTheme({
        colors: {
          primary: '#112233',
          secondary: '#112233',
          accent: '#112233',
          background: '#ffffff',
          text: '#000000',
        },
        branding: { logoUrl: 'javascript:alert(1)' },
      }),
    ).toThrow(ThemeValidationError);
  });

  it('accepts allowlisted theme including relative branding assets', () => {
    const theme = validateTheme({
      colors: {
        primary: '#0ea5e9',
        secondary: '#64748b',
        accent: '#22c55e',
        background: '#f8fafc',
        text: '#0f172a',
      },
      branding: {
        logoUrl: '/branding/demo/tenant-a-logo.svg',
        faviconUrl: '/branding/platform/favicon.svg',
      },
    });
    expect(theme.colors.primary).toBe('#0ea5e9');
    expect(theme.branding.logoUrl).toContain('tenant-a-logo');
  });
});

describe('buildExperienceContext', () => {
  it('builds context with resolved locale', () => {
    const ctx = buildExperienceContext({
      tenantId: 't1',
      userPreferredLocale: 'zh-CN',
      tenantDefaultLocale: 'en-US',
      supportedLocales: ['en-US', 'vi-VN', 'zh-CN'],
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(ctx.locale).toBe('zh-CN');
    expect(ctx.timezone).toBe('Asia/Ho_Chi_Minh');
  });
});
