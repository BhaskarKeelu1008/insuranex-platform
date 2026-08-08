import { describe, expect, it } from 'vitest';

import { resolveLocale } from './locale';
import { translate, buildCatalog } from './translate';
import { formatCurrency, formatDate, formatNumber } from './format';
import { validateTheme, ThemeValidationError } from './theme';
import { DEFAULT_CURRENCY_USD, DEFAULT_CURRENCY_VND } from './format';
import { buildExperienceContext } from './context';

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
});

describe('translate', () => {
  const catalog = buildCatalog([
    { locale: 'en-US', key: 'validation.required', value: '{field} is required' },
    { locale: 'vi-VN', key: 'validation.required', value: '{field} là bắt buộc' },
    { locale: 'en-US', key: 'resource.notFound', value: 'Resource not found' },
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
});

describe('formatting', () => {
  it('formats numbers and currency without mutating canonical value', () => {
    const value = 1000000.5;
    expect(formatNumber(value, 'en-US')).toContain('1');
    expect(formatCurrency(value, 'en-US', DEFAULT_CURRENCY_USD)).toContain('$');
    expect(formatCurrency(1_000_000, 'vi-VN', DEFAULT_CURRENCY_VND)).toContain('₫');
    expect(value).toBe(1000000.5);
  });

  it('formats dates in timezone', () => {
    const iso = '2026-12-31T12:00:00.000Z';
    const formatted = formatDate(iso, 'en-US', 'UTC');
    expect(formatted.length).toBeGreaterThan(0);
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

  it('accepts allowlisted theme', () => {
    const theme = validateTheme({
      colors: {
        primary: '#0ea5e9',
        secondary: '#64748b',
        accent: '#22c55e',
        background: '#f8fafc',
        text: '#0f172a',
      },
      branding: { logoUrl: 'https://cdn.example.com/logo-a.svg' },
    });
    expect(theme.colors.primary).toBe('#0ea5e9');
    expect(theme.branding.logoUrl).toContain('logo-a');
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
