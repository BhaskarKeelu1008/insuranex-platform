import { describe, expect, it } from 'vitest';
import { resolveEligibleAmount, verifyCoverage, verifyPolicyEligibility } from './types';

describe('coverage-engine', () => {
  it('rejects loss outside policy period', () => {
    const result = verifyPolicyEligibility({
      policyStatus: 'ACTIVE',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2026-12-31T00:00:00Z'),
      lossDate: new Date('2025-12-01T00:00:00Z'),
      currencyCode: 'USD',
    });
    expect(result.eligible).toBe(false);
    expect(result.issues).toContain('LOSS_BEFORE_INCEPTION');
  });

  it('applies limit and deductible without float drift', () => {
    const amounts = resolveEligibleAmount({
      currencyCode: 'USD',
      claimedAmount: '100000',
      limitAmount: '5000000',
      deductibleAmount: '10000',
      sumInsured: '10000000',
    });
    expect(amounts.eligibleAmount).toBe('90000.00');
  });

  it('marks Motor Own Damage eligible for same engine path as Property/Drone', () => {
    for (const coverCode of ['OWN_DAMAGE', 'FIRE', 'ACCIDENTAL_DAMAGE']) {
      const result = verifyCoverage({
        policy: {
          policyStatus: 'ISSUED',
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: new Date('2026-12-31T00:00:00Z'),
          lossDate: new Date('2026-08-01T00:00:00Z'),
          currencyCode: 'USD',
        },
        covers: [
          {
            coverCode,
            selected: true,
            claimedAmount: '50000',
            limitAmount: '1000000',
            deductibleAmount: '5000',
          },
        ],
        riskPresent: true,
        lossType: 'ACCIDENT',
      });
      expect(result.overall).toBe('ELIGIBLE');
      expect(result.covers[0]?.eligibleAmount).toBe('45000.00');
    }
  });

  it('returns NOT_ELIGIBLE when cover not selected', () => {
    const result = verifyCoverage({
      policy: {
        policyStatus: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        lossDate: new Date('2026-08-01T00:00:00Z'),
        currencyCode: 'USD',
      },
      covers: [{ coverCode: 'THEFT', selected: false, claimedAmount: '1000' }],
      riskPresent: true,
    });
    expect(result.covers[0]?.result).toBe('NOT_ELIGIBLE');
  });
});
