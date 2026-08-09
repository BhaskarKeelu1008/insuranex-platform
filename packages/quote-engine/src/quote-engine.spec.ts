import { describe, expect, it } from 'vitest';
import type { ProductSnapshot } from '@insuranex/product-engine';

import {
  assertQuoteStatusTransition,
  buildQuoteConfigSnapshot,
  canTransitionQuoteStatus,
  formatQuoteNumber,
  mapRuleOutcomeToQuoteStatus,
  resolveQuoteRuntimeFields,
  validateQuoteInputs,
} from './types';

const snapshot: ProductSnapshot = {
  schemaVersion: 1,
  product: {
    id: 'p1',
    code: 'PRIVATE_CAR',
    nameKey: 'product.private_car',
    descriptionKey: '',
    lobCode: 'MOTOR',
    businessStatus: 'ACTIVE',
    supportedCurrencies: ['USD', 'VND'],
    supportedLocales: ['en-US'],
    pricingConfig: { baseRate: '0.01' },
    effectiveFrom: null,
    effectiveTo: null,
  },
  subClasses: [],
  covers: [
    {
      assignmentId: 'a1',
      coverCode: 'OWN_DAMAGE',
      coverId: 'c1',
      subClassCode: null,
      assignmentKind: 'MANDATORY',
      mandatory: true,
      defaultSelected: true,
      displayOrder: 1,
      limitOverrides: {},
    },
  ],
  risks: [{ riskTypeCode: 'VEHICLE', riskTypeId: 'rt1', isPrimary: true, displayOrder: 1, config: {} }],
  fieldAssignments: [
    {
      targetType: 'RISK_TYPE',
      targetId: 'rt1',
      fieldItemId: 'f1',
      fieldCode: 'vehicle.registrationNumber',
      section: 'vehicle',
      displayOrder: 1,
      required: true,
      readOnly: null,
      visible: true,
      defaultValue: null,
      validationOverride: {},
      metadata: {},
    },
    {
      targetType: 'PRODUCT',
      targetId: 'p1',
      fieldItemId: 'f2',
      fieldCode: 'risk.sumInsured',
      section: 'main',
      displayOrder: 2,
      required: true,
      readOnly: null,
      visible: true,
      defaultValue: null,
      validationOverride: {},
      metadata: {},
    },
  ],
};

describe('quote-engine', () => {
  it('formats configurable quote numbers', () => {
    expect(formatQuoteNumber({ prefix: 'Q', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026)).toBe(
      'Q-2026-000001',
    );
  });

  it('enforces quote status transitions', () => {
    expect(canTransitionQuoteStatus('DRAFT', 'RATED')).toBe(true);
    expect(() => assertQuoteStatusTransition('DECLINED', 'APPROVED')).toThrow();
  });

  it('validates required fields and mandatory covers', () => {
    const issues = validateQuoteInputs({
      customerDisplayName: '',
      currencyCode: 'EUR',
      supportedCurrencies: ['USD'],
      fields: [{ fieldCode: 'vehicle.registrationNumber', section: 'vehicle', required: true }],
      values: {},
      covers: [{ coverCode: 'OWN_DAMAGE', mandatory: true, selected: false, assignmentKind: 'MANDATORY' }],
      risks: [],
    });
    expect(issues.some((i) => i.messageCode === 'FIELD_REQUIRED')).toBe(true);
    expect(issues.some((i) => i.messageCode === 'COVER_MANDATORY')).toBe(true);
    expect(issues.some((i) => i.messageCode === 'CURRENCY_UNSUPPORTED')).toBe(true);
    expect(issues.some((i) => i.messageCode === 'RISK_REQUIRED')).toBe(true);
  });

  it('resolves runtime fields from product snapshot without product-specific code', () => {
    const fields = resolveQuoteRuntimeFields(snapshot, {
      'vehicle.registrationNumber': { labelKey: 'field.vehicle.registrationNumber.label', technicalType: 'TEXT' },
      'risk.sumInsured': { labelKey: 'field.risk.sumInsured.label', technicalType: 'CURRENCY' },
    });
    expect(fields.map((f) => f.fieldCode)).toEqual(['vehicle.registrationNumber', 'risk.sumInsured']);
  });

  it('pins product snapshot into quote config snapshot', () => {
    const pinned = buildQuoteConfigSnapshot({
      productVersionId: 'ver-1',
      productSnapshot: snapshot,
      rules: [],
      currencyCode: 'USD',
    });
    expect(pinned.productVersionId).toBe('ver-1');
    expect(pinned.productSnapshot.product.code).toBe('PRIVATE_CAR');
  });

  it('maps rule outcomes to quote statuses', () => {
    expect(mapRuleOutcomeToQuoteStatus('REFER')).toBe('REFERRED');
    expect(mapRuleOutcomeToQuoteStatus('REQUIRE_APPROVAL')).toBe('APPROVAL_PENDING');
    expect(mapRuleOutcomeToQuoteStatus('PASS')).toBeNull();
  });
});
