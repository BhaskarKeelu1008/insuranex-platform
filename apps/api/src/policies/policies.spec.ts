import { describe, expect, it } from 'vitest';
import {
  buildIssuanceKey,
  evaluateIssuanceEligibility,
  formatPolicyNumber,
} from '@insuranex/policy-engine';
import { assertQuoteStatusTransition, canTransitionQuoteStatus } from '@insuranex/quote-engine';

describe('Phase 7 policy issuance helpers', () => {
  it('uses same issuance path for Motor/Property/Drone eligibility', () => {
    for (const product of ['PRIVATE_CAR', 'STANDARD_PROPERTY', 'COMMERCIAL_DRONE']) {
      const issues = evaluateIssuanceEligibility({
        quoteStatus: 'APPROVED',
        customerDisplayName: `${product} Customer`,
        productVersionId: 'pv',
        risksCount: 1,
        selectedCoversCount: 2,
        mandatoryCoversMissing: 0,
        hasPremium: true,
        pendingApprovals: 0,
      });
      expect(issues).toHaveLength(0);
    }
  });

  it('idempotency key is quoteId:quoteVersionId', () => {
    expect(buildIssuanceKey('q', 'v')).toBe('q:v');
  });

  it('policy numbers are configurable and quote converts APPROVED→CONVERTED', () => {
    expect(formatPolicyNumber({ prefix: 'POL', includeYear: true, padding: 6, lastSequence: 0 }, 2, 2026)).toBe(
      'POL-2026-000002',
    );
    expect(canTransitionQuoteStatus('APPROVED', 'CONVERTED')).toBe(true);
    expect(() => assertQuoteStatusTransition('APPROVED', 'CONVERTED')).not.toThrow();
  });
});
