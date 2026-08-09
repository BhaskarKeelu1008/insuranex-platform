import { describe, expect, it } from 'vitest';

import {
  allocateFacultative,
  allocatePolicyRisks,
  allocateQuotaShare,
  allocateSurplus,
  allocateExcessOfLoss,
  buildAllocationKey,
  selectHistoricalTreatyVersion,
  validateParticipantShares,
} from './types';

describe('reinsurance-engine', () => {
  it('allocates Motor quota share 40/60 without floating point drift', () => {
    const result = allocateQuotaShare({
      currencyCode: 'USD',
      grossSumInsured: '1000000',
      grossPremium: '100000',
      companyRetentionRate: '0.40',
      cededRate: '0.60',
    });
    expect(result.retentionSi).toBe('400000.00');
    expect(result.cededSi).toBe('600000.00');
    expect(result.retentionPremium).toBe('40000.00');
    expect(result.cededPremium).toBe('60000.00');
  });

  it('allocates Property surplus with capacity lines', () => {
    const result = allocateSurplus({
      currencyCode: 'INR',
      grossSumInsured: '3500000',
      grossPremium: '35000',
      retentionAmount: '1000000',
      capacityLines: '5',
    });
    expect(result.retentionSi).toBe('1000000.00');
    expect(result.cededSi).toBe('2500000.00');
  });

  it('represents XOL attachment and limit foundation', () => {
    const result = allocateExcessOfLoss({
      currencyCode: 'INR',
      grossSumInsured: '3500000',
      grossPremium: '35000',
      attachmentPoint: '1000000',
      layerLimit: '2000000',
    });
    expect(result.cededSi).toBe('2000000.00');
    expect(result.trace.method).toBe('EXCESS_OF_LOSS');
  });

  it('allocates Commercial Drone facultative shares', () => {
    const result = allocateFacultative({
      currencyCode: 'USD',
      grossSumInsured: '10000000',
      grossPremium: '50000',
      participants: [
        { role: 'COMPANY', code: 'COMPANY', shareRate: '0.50' },
        { role: 'REINSURER', code: 'RE_A', shareRate: '0.30' },
        { role: 'REINSURER', code: 'RE_B', shareRate: '0.20' },
      ],
    });
    expect(result.components.find((c) => c.participantCode === 'COMPANY')?.sumInsured).toBe('5000000.00');
    expect(result.components.find((c) => c.participantCode === 'RE_A')?.sumInsured).toBe('3000000.00');
    expect(result.components.find((c) => c.participantCode === 'RE_B')?.sumInsured).toBe('2000000.00');
  });

  it('selects historical treaty version by effective date', () => {
    const v1 = {
      versionNumber: 1,
      status: 'SUPERSEDED',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2026-06-30T23:59:59Z'),
    };
    const v2 = {
      versionNumber: 2,
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-07-01T00:00:00Z'),
      effectiveTo: new Date('2026-12-31T23:59:59Z'),
    };
    const selected = selectHistoricalTreatyVersion([v1, v2], new Date('2026-03-15T00:00:00Z'));
    expect(selected?.versionNumber).toBe(1);
  });

  it('validates participant shares and builds allocation keys', () => {
    expect(
      validateParticipantShares([
        { role: 'COMPANY', code: 'COMPANY', shareRate: '0.40' },
        { role: 'REINSURER', code: 'A', shareRate: '0.60' },
      ]).valid,
    ).toBe(true);
    expect(buildAllocationKey({ policyVersionId: 'pv', riskId: 'r', treatyVersionId: 'tv' })).toBe(
      'pv:r:tv:*',
    );
  });

  it('uses the same engine path for Motor Property and Drone risks', () => {
    const asOf = new Date('2026-03-01T00:00:00Z');
    const baseTreaty = {
      id: 'tv1',
      treatyId: 't1',
      treatyCode: 'MOTOR_QS',
      treatyType: 'QUOTA_SHARE' as const,
      versionNumber: 1,
      priority: 100,
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: null,
      currencyCode: 'USD',
      companyRetentionRate: '0.40',
      cededRate: '0.60',
      applicableLobs: [],
      applicableProducts: [],
      applicableCovers: [],
      participants: [
        { role: 'COMPANY' as const, code: 'COMPANY', shareRate: '0.40' },
        { role: 'REINSURER' as const, code: 'POOL', shareRate: '0.60' },
      ],
    };
    const { allocations } = allocatePolicyRisks({
      treaties: [baseTreaty],
      risks: [
        {
          riskId: 'motor',
          fieldValues: {},
          coverCodes: ['OD'],
          sumInsured: '1000000',
          premium: '10000',
          productCode: 'MOTOR_PRIVATE_CAR',
        },
        {
          riskId: 'property',
          fieldValues: {},
          coverCodes: ['FIRE'],
          sumInsured: '1000000',
          premium: '10000',
          productCode: 'STANDARD_PROPERTY',
        },
        {
          riskId: 'drone',
          fieldValues: {},
          coverCodes: ['THEFT'],
          sumInsured: '1000000',
          premium: '10000',
          productCode: 'COMMERCIAL_DRONE',
        },
      ],
      currencyCode: 'USD',
      asOf,
    });
    expect(allocations).toHaveLength(3);
    expect(allocations.every((a) => a.cededSumInsured === '600000.00')).toBe(true);
  });
});
