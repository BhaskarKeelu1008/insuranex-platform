import { describe, expect, it } from 'vitest';

import { sanitizeCorrelationId } from './correlation';
import { assertProductionEnv, validateProductionEnv } from './env';
import { createLogger, redactObject } from './logger';

describe('observability', () => {
  it('accepts UUID correlation ids and rejects oversized ones', () => {
    expect(sanitizeCorrelationId('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11')).toBe(
      'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    );
    expect(sanitizeCorrelationId('x'.repeat(200))).toBeNull();
    expect(sanitizeCorrelationId('bad id with spaces')).toBeNull();
  });

  it('redacts secrets from log fields', () => {
    const redacted = redactObject({
      password: 'secret',
      token: 'abc',
      tenantId: 't1',
    });
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.token).toBe('[REDACTED]');
    expect(redacted.tenantId).toBe('t1');
  });

  it('writes structured JSON logs', () => {
    const lines: string[] = [];
    const logger = createLogger({
      service: 'test',
      sink: (line) => lines.push(line),
      env: { LOG_LEVEL: 'info' },
    });
    logger.info('hello', { operation: 'policy.issue', durationMs: 12, status: 'success' });
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(parsed.level).toBe('info');
    expect(parsed.message).toBe('hello');
    expect(parsed.operation).toBe('policy.issue');
    expect(parsed.service).toBe('test');
  });

  it('fails production env validation on weak config', () => {
    const result = validateProductionEnv({
      NODE_ENV: 'production',
      DATABASE_URL: '',
      JWT_SECRET: 'short',
      CORS_ORIGINS: '*',
    });
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.key === 'CORS_ORIGINS')).toBe(true);
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://x',
        JWT_SECRET: 'x'.repeat(40),
        REDIS_URL: 'redis://localhost:6379',
        CORS_ORIGINS: 'https://admin.example.com',
      }),
    ).not.toThrow();
  });
});
