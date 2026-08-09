import { describe, expect, it } from 'vitest';
import {
  buildCommissionIdempotencyKey,
  buildReversalAmount,
  calculateAdjustmentCommission,
  calculateCommission,
  selectHistoricalCommissionVersion,
  selectTier,
} from './index';

describe('commission-engine', () => {
  it('calculates Motor 10% on 100000 via same path as Property/Drone', () => {
    for (const lob of ['MOTOR', 'PROPERTY', 'DRONE']) {
      const result = calculateCommission({
        definition: {
          match: { lob },
          basis: 'GROSS_PREMIUM',
          rate: '0.10',
        },
        premiums: { currencyCode: 'USD', grossPremium: '100000' },
        producers: [{ producerId: 'a', shareRate: '1', producerRole: 'AGENT' }],
        ruleCode: 'DEMO',
      });
      expect(result.commissionAmount).toBe('10000.00');
      expect(result.trace.basis).toBe('GROSS_PREMIUM');
    }
  });

  it('calculates Property broker 12% on 500000', () => {
    const result = calculateCommission({
      definition: { basis: 'GROSS_PREMIUM', rate: '0.12' },
      premiums: { currencyCode: 'USD', grossPremium: '500000' },
      producers: [{ producerId: 'b', shareRate: '1' }],
    });
    expect(result.commissionAmount).toBe('60000.00');
  });

  it('splits Drone commission 60/40', () => {
    const result = calculateCommission({
      definition: { basis: 'GROSS_PREMIUM', rate: '0.10' },
      premiums: { currencyCode: 'USD', grossPremium: '1000000' },
      producers: [
        { producerId: 'a', shareRate: '0.6', producerRole: 'BROKER' },
        { producerId: 'b', shareRate: '0.4', producerRole: 'BROKER' },
      ],
    });
    expect(result.commissionAmount).toBe('100000.00');
    expect(result.components[0]?.amount).toBe('60000.00');
    expect(result.components[1]?.amount).toBe('40000.00');
  });

  it('posts endorsement adjustment only', () => {
    const adj = calculateAdjustmentCommission({
      definition: { basis: 'GROSS_PREMIUM', rate: '0.10' },
      currencyCode: 'USD',
      premiumAdjustment: '20000',
      producers: [{ producerId: 'a', shareRate: '1' }],
    });
    expect(adj.commissionAmount).toBe('2000.00');
  });

  it('builds cancellation reversal amount', () => {
    expect(buildReversalAmount('10000.00', 'USD')).toBe('-10000.00');
  });

  it('selects historical rule version and tiers', () => {
    const v1 = {
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-01-01'),
      effectiveTo: new Date('2026-06-30T23:59:59Z'),
      versionNumber: 1,
    };
    const v2 = {
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-07-01'),
      effectiveTo: null,
      versionNumber: 2,
    };
    expect(selectHistoricalCommissionVersion([v1, v2], new Date('2026-03-01'))?.versionNumber).toBe(
      1,
    );
    const tier = selectTier({
      basisAmount: '2000000',
      tiers: [
        { minAmount: '0', maxAmount: '1000000', rate: '0.05' },
        { minAmount: '1000000', maxAmount: '5000000', rate: '0.07' },
        { minAmount: '5000000', maxAmount: null, rate: '0.10' },
      ],
    });
    expect(tier?.rate).toBe('0.07');
  });

  it('builds idempotency keys', () => {
    expect(
      buildCommissionIdempotencyKey({
        transactionType: 'EARNED',
        policyId: 'p1',
        policyVersionId: 'v1',
        producerId: 'a',
        ruleVersionId: 'r1',
        sourceEvent: 'POLICY_ISSUED',
      }),
    ).toContain('EARNED:p1:v1:a:r1:POLICY_ISSUED');
  });

  it('rejects invalid splits', () => {
    expect(() =>
      calculateCommission({
        definition: { basis: 'GROSS_PREMIUM', rate: '0.10' },
        premiums: { currencyCode: 'USD', grossPremium: '100' },
        producers: [
          { producerId: 'a', shareRate: '0.5' },
          { producerId: 'b', shareRate: '0.3' },
        ],
      }),
    ).toThrow('COMMISSION_SPLIT_INVALID');
  });
});
