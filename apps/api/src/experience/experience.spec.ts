import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  resolveLocale,
  translate,
  MESSAGE_CODES,
  MESSAGE_KEYS,
} from '@insuranex/experience-engine';

describe('Phase 4 localized API message model', () => {
  it('keeps message codes stable across locales', () => {
    const catalog = buildCatalog([
      { locale: 'en-US', key: MESSAGE_KEYS.RESOURCE_NOT_FOUND, value: 'Resource not found' },
      { locale: 'vi-VN', key: MESSAGE_KEYS.RESOURCE_NOT_FOUND, value: 'Không tìm thấy tài nguyên' },
      { locale: 'zh-CN', key: MESSAGE_KEYS.RESOURCE_NOT_FOUND, value: '未找到资源' },
      { locale: 'hi-IN', key: MESSAGE_KEYS.RESOURCE_NOT_FOUND, value: 'संसाधन नहीं मिला' },
      { locale: 'en-US', key: MESSAGE_KEYS.USER_CREATED, value: 'User created successfully' },
      { locale: 'hi-IN', key: MESSAGE_KEYS.USER_CREATED, value: 'उपयोगकर्ता सफलतापूर्वक बनाया गया' },
    ]);

    expect(MESSAGE_CODES.RESOURCE_NOT_FOUND).toBe('RESOURCE_NOT_FOUND');
    expect(MESSAGE_KEYS.USER_CREATED).toBe('user.created');

    const en = translate({
      key: MESSAGE_KEYS.RESOURCE_NOT_FOUND,
      locale: 'en-US',
      catalog,
      tenantDefaultLocale: 'en-US',
    });
    const vi = translate({
      key: MESSAGE_KEYS.RESOURCE_NOT_FOUND,
      locale: 'vi-VN',
      catalog,
      tenantDefaultLocale: 'en-US',
    });
    const zh = translate({
      key: MESSAGE_KEYS.RESOURCE_NOT_FOUND,
      locale: 'zh-CN',
      catalog,
      tenantDefaultLocale: 'en-US',
    });
    const hi = translate({
      key: MESSAGE_KEYS.USER_CREATED,
      locale: 'hi-IN',
      catalog,
      tenantDefaultLocale: 'en-US',
    });

    expect(en).toBe('Resource not found');
    expect(vi).toBe('Không tìm thấy tài nguyên');
    expect(zh).toBe('未找到资源');
    expect(hi).toBe('उपयोगकर्ता सफलतापूर्वक बनाया गया');
  });

  it('does not let Accept-Language override when policy disabled', () => {
    const locale = resolveLocale({
      userPreferredLocale: null,
      tenantDefaultLocale: 'vi-VN',
      supportedLocales: ['en-US', 'vi-VN'],
      acceptLanguage: 'zh-CN',
      allowAcceptLanguage: false,
    });
    expect(locale).toBe('vi-VN');
  });
});
