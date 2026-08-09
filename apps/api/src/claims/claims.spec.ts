import { describe, expect, it } from 'vitest';
import { buildFnolKey, formatClaimNumber } from '@insuranex/claim-engine';
import { verifyCoverage } from '@insuranex/coverage-engine';

describe('Phase 10 claims helpers', () => {
  it('uses same coverage path for Motor Property Drone covers', () => {
    for (const coverCode of ['OWN_DAMAGE', 'FIRE', 'ACCIDENTAL_DAMAGE']) {
      const result = verifyCoverage({
        policy: {
          policyStatus: 'ISSUED',
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: new Date('2026-12-31T00:00:00Z'),
          lossDate: new Date('2026-08-01T00:00:00Z'),
          currencyCode: 'USD',
        },
        covers: [{ coverCode, selected: true, claimedAmount: '10000', deductibleAmount: '1000' }],
        riskPresent: true,
      });
      expect(result.overall).toBe('ELIGIBLE');
    }
    expect(formatClaimNumber({ prefix: 'CLM', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026)).toBe(
      'CLM-2026-000001',
    );
    expect(buildFnolKey({ policyId: 'p', lossDateIso: '2026-08-01T00:00:00Z', estimatedLoss: '1' })).toContain('p:');
  });
});
