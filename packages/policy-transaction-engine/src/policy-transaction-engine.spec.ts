import { describe, expect, it } from 'vitest';

import {
  applyChangesInMemory,
  assertOptimisticConcurrency,
  buildBeforeAfter,
  buildExecutionKey,
  canTransitionTransactionStatus,
  recalculatePremiumImpact,
  validateEffectiveDate,
} from './types';

describe('policy-transaction-engine', () => {
  it('builds before/after and applies changes in memory', () => {
    const changes = [
      {
        fieldKey: 'vehicle.registrationNumber',
        op: 'UPDATE' as const,
        oldValue: 'TN01AB1234',
        newValue: 'TN01XY9999',
      },
      { fieldKey: 'cover.THEFT', op: 'ADD' as const, newValue: true },
    ];
    expect(buildBeforeAfter(changes)[0]?.newValue).toBe('TN01XY9999');
    const applied = applyChangesInMemory({
      fieldValues: { 'vehicle.registrationNumber': 'TN01AB1234', 'risk.sumInsured': 100000 },
      selectedCoverCodes: ['OWN_DAMAGE'],
      changes,
    });
    expect(applied.fieldValues['vehicle.registrationNumber']).toBe('TN01XY9999');
    expect(applied.selectedCoverCodes).toContain('THEFT');
  });

  it('recalculates premium impact using rating engine', () => {
    const result = recalculatePremiumImpact({
      currencyCode: 'USD',
      fieldValues: { 'risk.sumInsured': '1000000' },
      selectedCoverCodes: ['THEFT'],
      pricingConfig: { baseRate: '0.01', coverRates: { THEFT: '0.002' }, taxRate: '0.1' },
      rules: [],
      previousTotalPayable: '10000.00',
    });
    expect(Number(result.newTotalPayable)).toBeGreaterThan(0);
    expect(result.premiumAdjustment).toBeTruthy();
  });

  it('guards concurrency and status transitions', () => {
    expect(() =>
      assertOptimisticConcurrency({ basePolicyVersionNumber: 1, currentPolicyVersionNumber: 2 }),
    ).toThrow('POLICY_VERSION_CHANGED');
    expect(canTransitionTransactionStatus('APPROVED', 'EXECUTED')).toBe(true);
    expect(buildExecutionKey('p', 't')).toBe('p:t');
  });

  it('validates effective dates', () => {
    const issues = validateEffectiveDate({
      effectiveDate: new Date('2025-01-01T00:00:00Z'),
      policyEffectiveFrom: new Date('2026-01-01T00:00:00Z'),
      policyEffectiveTo: new Date('2026-12-31T00:00:00Z'),
      allowBackdating: false,
      asOf: new Date('2026-06-01T00:00:00Z'),
    });
    expect(issues.some((i) => i.code === 'EFFECTIVE_BEFORE_POLICY')).toBe(true);
  });
});
