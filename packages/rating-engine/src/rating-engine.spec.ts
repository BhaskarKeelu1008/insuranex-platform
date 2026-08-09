import { describe, expect, it } from 'vitest';

import { moneyFromDecimal, moneyMulRate, moneyToDecimalString } from './money';
import { calculatePremium } from './pricing';

describe('rating-engine money', () => {
  it('avoids float drift for rate multiplication', () => {
    const sum = moneyFromDecimal('1000000', 'USD', 2);
    const premium = moneyMulRate(sum, '0.012');
    expect(moneyToDecimalString(premium)).toBe('12000.00');
  });

  it('supports zero-decimal currencies', () => {
    const sum = moneyFromDecimal('1000000', 'VND', 0);
    const premium = moneyMulRate(sum, '0.01');
    expect(moneyToDecimalString(premium)).toBe('10000');
  });
});

describe('rating-engine pricing', () => {
  it('produces explainable components and trace', () => {
    const result = calculatePremium({
      currencyCode: 'USD',
      sumInsured: '1000000',
      selectedCoverCodes: ['FLOOD'],
      pricingConfig: {
        baseRate: '0.012',
        coverRates: { FLOOD: '0.0015' },
        discountRate: '0.05',
        taxRate: '0.1',
        feeAmount: '50',
      },
    });

    expect(result.components.find((c) => c.code === 'BASE')?.amount).toBe('12000.00');
    expect(result.components.find((c) => c.code === 'FLOOD')?.amount).toBe('1500.00');
    expect(result.trace.steps.some((s) => s.step === 'BASE')).toBe(true);
    expect(Number(result.totalPayable)).toBeGreaterThan(0);
  });
});
