import { describe, expect, it } from 'vitest';
import {
  allocateQuotaShare,
  allocateSurplus,
  allocateFacultative,
  buildReinsuranceExecutionKey,
} from '@insuranex/reinsurance-engine';

describe('Phase 9 reinsurance API helpers', () => {
  it('covers Motor Property and Drone allocation shapes', () => {
    expect(
      allocateQuotaShare({
        currencyCode: 'USD',
        grossSumInsured: '1000000',
        grossPremium: '10000',
        companyRetentionRate: '0.40',
        cededRate: '0.60',
      }).cededSi,
    ).toBe('600000.00');
    expect(
      allocateSurplus({
        currencyCode: 'INR',
        grossSumInsured: '3500000',
        grossPremium: '35000',
        retentionAmount: '1000000',
        capacityLines: '5',
      }).cededSi,
    ).toBe('2500000.00');
    expect(
      allocateFacultative({
        currencyCode: 'USD',
        grossSumInsured: '10000000',
        grossPremium: '50000',
        participants: [
          { role: 'COMPANY', code: 'COMPANY', shareRate: '0.50' },
          { role: 'REINSURER', code: 'A', shareRate: '0.30' },
          { role: 'REINSURER', code: 'B', shareRate: '0.20' },
        ],
      }).components.find((c) => c.participantCode === 'A')?.sumInsured,
    ).toBe('3000000.00');
    expect(buildReinsuranceExecutionKey({ policyId: 'p', policyVersionId: 'v', configFingerprint: 't@1' })).toBe(
      'p:v:t@1',
    );
  });
});
