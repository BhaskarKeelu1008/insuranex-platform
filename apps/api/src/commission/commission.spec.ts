import { describe, expect, it } from 'vitest';
import {
  calculateCommission,
  buildCommissionIdempotencyKey,
  selectHistoricalCommissionVersion,
} from '@insuranex/commission-engine';
import { assertNoCircularParent } from '@insuranex/distribution-engine';

describe('Phase 13 distribution/commission API helpers', () => {
  it('uses shared engines for Motor/Property/Drone', () => {
    const motor = calculateCommission({
      definition: { basis: 'GROSS_PREMIUM', rate: '0.10' },
      premiums: { currencyCode: 'USD', grossPremium: '100000' },
      producers: [{ producerId: 'a', shareRate: '1' }],
    });
    expect(motor.commissionAmount).toBe('10000.00');
    expect(
      buildCommissionIdempotencyKey({
        transactionType: 'EARNED',
        policyId: 'p',
        producerId: 'a',
        sourceEvent: 'POLICY_ISSUED',
      }),
    ).toContain('EARNED');
    expect(
      selectHistoricalCommissionVersion(
        [
          {
            status: 'PUBLISHED',
            effectiveFrom: new Date('2026-01-01'),
            effectiveTo: new Date('2026-06-30'),
            versionNumber: 1,
          },
        ],
        new Date('2026-03-01'),
      )?.versionNumber,
    ).toBe(1);
    expect(() =>
      assertNoCircularParent({
        producerId: 'a',
        parentProducerId: 'a',
        parentsById: new Map([['a', null]]),
      }),
    ).toThrow();
  });
});
