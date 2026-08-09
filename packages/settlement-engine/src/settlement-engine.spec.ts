import { describe, expect, it } from 'vitest';
import {
  allocateSettlementReinsurance,
  calculateSettlement,
  evaluateClaimClosureEligibility,
} from './index';

describe('settlement-engine', () => {
  it('Motor path: assessment → limit → deductible', () => {
    const result = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '500000',
      assessedAmount: '450000',
      coverLimit: '400000',
      deductibleFixed: '20000',
      config: { applyDepreciation: false, applyExcess: false, applyRecoveries: false, applySalvage: false },
    });
    expect(result.approvedAmount).toBe('380000.00');
    expect(result.trace.pipelineOrder).toContain('DEDUCTIBLE');
  });

  it('Property path: sublimit + deductible (same engine)', () => {
    const result = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '1000000',
      assessedAmount: '800000',
      sublimit: '600000',
      deductibleFixed: '50000',
      config: {
        applyCoverLimit: false,
        applySumInsured: false,
        applyDepreciation: false,
        applyExcess: false,
        applyRecoveries: false,
        applySalvage: false,
      },
    });
    expect(result.approvedAmount).toBe('550000.00');
  });

  it('Drone path: limit + deductible + RI foundation', () => {
    const result = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '2000000',
      assessedAmount: '1500000',
      coverLimit: '1200000',
      deductibleFixed: '100000',
      config: { applyDepreciation: false, applyExcess: false, applyRecoveries: false, applySalvage: false },
    });
    expect(result.approvedAmount).toBe('1100000.00');
    const ri = allocateSettlementReinsurance({
      currencyCode: 'USD',
      grossSettlement: result.approvedAmount,
      retentionRate: '0.40',
      cededRate: '0.60',
    });
    expect(ri.retention).toBe('440000.00');
    expect(ri.ceded).toBe('660000.00');
  });

  it('applies percentage deductible with HALF_UP rounding', () => {
    const result = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '100000',
      assessedAmount: '100000',
      config: {
        applyCoverLimit: false,
        applySublimit: false,
        applySumInsured: false,
        applyDepreciation: false,
        applyExcess: false,
        applyRecoveries: false,
        applySalvage: false,
        deductibleType: 'PERCENTAGE',
        deductiblePercent: '0.10',
      },
    });
    expect(result.approvedAmount).toBe('90000.00');
  });

  it('keeps excess separate from deductible', () => {
    const result = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '100000',
      assessedAmount: '100000',
      deductibleFixed: '10000',
      excessAmount: '5000',
      config: {
        applyCoverLimit: false,
        applySublimit: false,
        applySumInsured: false,
        applyDepreciation: false,
        applyRecoveries: false,
        applySalvage: false,
      },
    });
    expect(result.approvedAmount).toBe('85000.00');
  });

  it('evaluates closure eligibility', () => {
    expect(
      evaluateClaimClosureEligibility({
        settlementStatuses: ['PAID'],
        pendingPaymentStatuses: [],
        outstandingMinorTotal: 0n,
      }).eligible,
    ).toBe(true);
    expect(
      evaluateClaimClosureEligibility({
        settlementStatuses: ['APPROVED'],
        pendingPaymentStatuses: ['PROCESSING'],
        outstandingMinorTotal: 100n,
      }).eligible,
    ).toBe(false);
  });
});
