import { describe, expect, it } from 'vitest';

import {
  buildIssuanceKey,
  buildPolicyIssuanceSnapshot,
  evaluateIssuanceEligibility,
  formatPolicyNumber,
} from './types';

describe('policy-engine', () => {
  it('formats configurable policy numbers', () => {
    expect(
      formatPolicyNumber({ prefix: 'POL', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026),
    ).toBe('POL-2026-000001');
  });

  it('builds idempotent issuance keys', () => {
    expect(buildIssuanceKey('q1', 'v1')).toBe('q1:v1');
  });

  it('requires approved quote with premium, risks, and covers', () => {
    const issues = evaluateIssuanceEligibility({
      quoteStatus: 'DRAFT',
      customerDisplayName: '',
      productVersionId: null,
      risksCount: 0,
      selectedCoversCount: 0,
      mandatoryCoversMissing: 1,
      hasPremium: false,
      pendingApprovals: 1,
    });
    expect(issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        'QUOTE_NOT_APPROVED',
        'CUSTOMER_REQUIRED',
        'PRODUCT_VERSION_MISSING',
        'RISK_REQUIRED',
        'COVER_REQUIRED',
        'MANDATORY_COVER_MISSING',
        'PREMIUM_REQUIRED',
        'APPROVAL_PENDING',
      ]),
    );
  });

  it('passes when approved quote is complete', () => {
    expect(
      evaluateIssuanceEligibility({
        quoteStatus: 'APPROVED',
        customerDisplayName: 'Acme',
        productVersionId: 'pv1',
        risksCount: 1,
        selectedCoversCount: 2,
        mandatoryCoversMissing: 0,
        hasPremium: true,
        pendingApprovals: 0,
      }),
    ).toHaveLength(0);
  });

  it('pins snapshot currency and totals', () => {
    const snap = buildPolicyIssuanceSnapshot({
      currencyCode: 'USD',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2026-12-31T00:00:00Z'),
      quote: { id: 'q', quoteNumber: 'Q-1', versionId: 'v', versionNumber: 1, status: 'APPROVED' },
      customer: { id: null, displayName: 'A' },
      product: { id: 'p', versionId: 'pv' },
      quoteConfigSnapshot: { schemaVersion: 1 },
      inputSnapshot: {},
      calculationTrace: {},
      ruleResult: {},
      risks: [],
      covers: [],
      premiumComponents: [],
      totals: { totalPremium: '100', totalTax: '10', totalFees: '0', totalPayable: '110' },
    });
    expect(snap.currencyCode).toBe('USD');
    expect(snap.totals.totalPayable).toBe('110');
  });
});
