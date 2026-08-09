import { describe, expect, it } from 'vitest';

import {
  assertOutboxTransition,
  classifyOutboxError,
  loadOutboxRetryConfig,
  nextBackoffMs,
} from './policy';

describe('finance-outbox policy', () => {
  it('classifies permanent accounting errors as NON_RETRYABLE', () => {
    expect(classifyOutboxError(new Error('ACCOUNTING_RULE_NOT_FOUND')).class).toBe('NON_RETRYABLE');
    expect(classifyOutboxError(new Error('ACCOUNTING_PERIOD_CLOSED:period')).class).toBe('NON_RETRYABLE');
    expect(classifyOutboxError(new Error('ECONNRESET')).class).toBe('RETRYABLE');
  });

  it('computes backoff from centralized config', () => {
    const config = loadOutboxRetryConfig({
      FINANCE_OUTBOX_MAX_ATTEMPTS: '5',
      FINANCE_OUTBOX_BACKOFF_MS: '1000,2000,4000',
    });
    expect(config.maxAttempts).toBe(5);
    expect(nextBackoffMs(config, 1)).toBe(1000);
    expect(nextBackoffMs(config, 3)).toBe(4000);
    expect(nextBackoffMs(config, 10)).toBe(4000);
  });

  it('enforces outbox state transitions', () => {
    expect(() => assertOutboxTransition('PENDING', 'PROCESSING')).not.toThrow();
    expect(() => assertOutboxTransition('PROCESSING', 'PROCESSED')).not.toThrow();
    expect(() => assertOutboxTransition('DEAD', 'PENDING')).not.toThrow();
    expect(() => assertOutboxTransition('PROCESSED', 'PENDING')).toThrow(/INVALID_OUTBOX_TRANSITION/);
  });
});
