import { describe, expect, it } from 'vitest';
import {
  assertQuoteStatusTransition,
  canTransitionQuoteStatus,
  formatQuoteNumber,
  validateQuoteInputs,
} from '@insuranex/quote-engine';
import { calculatePremium } from '@insuranex/rating-engine';
import { evaluateRules } from '@insuranex/rule-engine';

describe('Phase 6 quote orchestration helpers', () => {
  it('supports Motor/Property/Drone with the same validation + pricing path', () => {
    for (const productCode of ['PRIVATE_CAR', 'STANDARD_PROPERTY', 'COMMERCIAL_DRONE']) {
      const issues = validateQuoteInputs({
        customerDisplayName: 'Demo Customer',
        currencyCode: 'USD',
        supportedCurrencies: ['USD'],
        fields: [{ fieldCode: 'risk.sumInsured', section: 'main', required: true, technicalType: 'CURRENCY' }],
        values: { 'risk.sumInsured': 100000 },
        covers: [{ coverCode: 'BASE', mandatory: true, selected: true, assignmentKind: 'MANDATORY' }],
        risks: [{ riskTypeCode: productCode === 'PRIVATE_CAR' ? 'VEHICLE' : 'BUILDING', sequence: 1, fieldValues: {} }],
      });
      expect(issues).toHaveLength(0);

      const priced = calculatePremium({
        currencyCode: 'USD',
        sumInsured: '100000',
        selectedCoverCodes: ['THEFT'],
        pricingConfig: {
          baseRate: '0.01',
          coverRates: { THEFT: '0.002' },
          taxRate: '0.1',
        },
      });
      expect(priced.totalPayable).toBeTruthy();
      expect(priced.trace.steps.length).toBeGreaterThan(0);
    }
  });

  it('refers high vehicle age via sandboxed rules', () => {
    const result = evaluateRules(
      [
        {
          code: 'MOTOR_HIGH_AGE',
          nameKey: 'rule.motor_high_age',
          priority: 10,
          conditions: [{ field: 'vehicle.age', op: 'gt', value: 15 }],
          actions: [{ type: 'REFER', messageKey: 'rule.motor_high_age.message' }],
          status: 'ACTIVE',
        },
      ],
      { 'vehicle.age': 20 },
    );
    expect(result.outcome).toBe('REFER');
  });

  it('formats quote numbers and guards status transitions', () => {
    expect(formatQuoteNumber({ prefix: 'Q', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026)).toBe(
      'Q-2026-000001',
    );
    expect(canTransitionQuoteStatus('DRAFT', 'RATED')).toBe(true);
    expect(() => assertQuoteStatusTransition('APPROVED', 'DRAFT')).toThrow();
  });
});
