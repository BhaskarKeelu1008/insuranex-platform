import { describe, expect, it } from 'vitest';
import {
  assertOptimisticClaimVersion,
  buildFnolKey,
  canTransitionClaimStatus,
  computeReserveAdjustment,
  formatClaimNumber,
} from './types';

describe('claim-engine', () => {
  it('formats claim numbers and builds FNOL keys', () => {
    expect(
      formatClaimNumber({ prefix: 'CLM', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026),
    ).toBe('CLM-2026-000001');
    expect(
      buildFnolKey({
        policyId: 'p1',
        lossDateIso: '2026-08-01T00:00:00.000Z',
        lossType: 'ACCIDENT',
        estimatedLoss: '10000',
      }),
    ).toBe('p1:2026-08-01:ACCIDENT:10000');
  });

  it('guards claim status and concurrency', () => {
    expect(canTransitionClaimStatus('FNOL', 'REGISTERED')).toBe(true);
    expect(canTransitionClaimStatus('CLOSED', 'APPROVED')).toBe(false);
    expect(() =>
      assertOptimisticClaimVersion({ expectedVersion: 1, currentVersion: 2 }),
    ).toThrow('CLAIM_VERSION_CHANGED');
  });

  it('computes reserve adjustments with money math', () => {
    expect(
      computeReserveAdjustment({ currencyCode: 'USD', oldAmount: '100000', newAmount: '150000' }).adjustment,
    ).toBe('50000.00');
  });
});
