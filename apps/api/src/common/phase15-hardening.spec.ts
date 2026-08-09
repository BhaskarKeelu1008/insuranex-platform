import { describe, expect, it, beforeEach } from 'vitest';

import { resolveCorsOrigins } from './cors';
import {
  checkRateLimit,
  loadLoginRateLimitConfig,
  recordRateLimitFailure,
  resetMemoryRateLimitStore,
} from './rate-limit';
import { buildPageMeta, parsePageParams } from './pagination';

describe('Phase 15 CORS', () => {
  it('defaults to localhost in development when unset', () => {
    const origins = resolveCorsOrigins({ NODE_ENV: 'development' });
    expect(Array.isArray(origins)).toBe(true);
    expect(origins).toContain('http://localhost:5173');
  });

  it('parses allowlist', () => {
    expect(resolveCorsOrigins({ CORS_ORIGINS: 'https://a.example, https://b.example' })).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });

  it('rejects * in production', () => {
    expect(() => resolveCorsOrigins({ NODE_ENV: 'production', CORS_ORIGINS: '*' })).toThrow(
      /CORS_ORIGINS=\*/,
    );
  });

  it('returns empty allowlist in production when unset', () => {
    expect(resolveCorsOrigins({ NODE_ENV: 'production' })).toEqual([]);
  });
});

describe('Phase 15 pagination', () => {
  it('parses page/pageSize with caps', () => {
    expect(parsePageParams({ page: '2', pageSize: '25' })).toEqual({
      page: 2,
      pageSize: 25,
      offset: 25,
    });
    expect(parsePageParams({ pageSize: '999' }).pageSize).toBe(200);
    expect(buildPageMeta(1, 50, 120)).toEqual({
      page: 1,
      pageSize: 50,
      total: 120,
      totalPages: 3,
    });
  });
});

describe('Phase 15 login rate limit (memory fallback)', () => {
  beforeEach(() => {
    resetMemoryRateLimitStore();
    delete process.env.REDIS_URL;
  });

  it('blocks after max failures', async () => {
    const config = loadLoginRateLimitConfig({
      LOGIN_RATE_LIMIT_MAX: '3',
      LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
      LOGIN_RATE_LIMIT_PREFIX: 'test:login',
    });
    const key = 'tenant:user@example.com';
    await recordRateLimitFailure(key, config);
    await recordRateLimitFailure(key, config);
    await recordRateLimitFailure(key, config);
    await expect(checkRateLimit(key, config)).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });
});
