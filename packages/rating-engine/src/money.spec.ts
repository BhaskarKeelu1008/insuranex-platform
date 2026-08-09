import { describe, expect, it } from 'vitest';
import {
  currencyScale,
  decimalIsNegative,
  decimalIsNonZero,
  moneyAbs,
  moneyAdd,
  moneyCmp,
  moneyFromDecimal,
  moneyIsZero,
  moneyMulRate,
  moneyToDecimalString,
  moneyZero,
} from './money';

describe('Phase 15 money safety', () => {
  it('uses zero scale for VND/JPY/KRW and two for USD/INR/CNY', () => {
    expect(currencyScale('VND')).toBe(0);
    expect(currencyScale('JPY')).toBe(0);
    expect(currencyScale('KRW')).toBe(0);
    expect(currencyScale('USD')).toBe(2);
    expect(currencyScale('INR')).toBe(2);
    expect(currencyScale('CNY')).toBe(2);
  });

  it('adds without floating-point drift (USD)', () => {
    const a = moneyFromDecimal('0.1', 'USD', 2);
    const b = moneyFromDecimal('0.2', 'USD', 2);
    expect(moneyToDecimalString(moneyAdd(a, b))).toBe('0.30');
  });

  it('handles VND integer amounts', () => {
    const a = moneyFromDecimal('1000', 'VND', 0);
    const b = moneyFromDecimal('250', 'VND', 0);
    expect(moneyToDecimalString(moneyAdd(a, b))).toBe('1250');
  });

  it('applies HALF_UP rate multiply', () => {
    const premium = moneyFromDecimal('100.00', 'USD', 2);
    expect(moneyToDecimalString(moneyMulRate(premium, '0.125'))).toBe('12.50');
  });

  it('decimalIsNonZero / negative helpers', () => {
    expect(decimalIsNonZero('0.00', 'USD')).toBe(false);
    expect(decimalIsNonZero('0.01', 'USD')).toBe(true);
    expect(decimalIsNegative('-1.00', 'USD')).toBe(true);
    expect(decimalIsNegative('1.00', 'USD')).toBe(false);
    expect(moneyIsZero(moneyZero('USD', 2))).toBe(true);
    expect(moneyToDecimalString(moneyAbs(moneyFromDecimal('-12.34', 'USD', 2)))).toBe('12.34');
  });

  it('moneyCmp orders amounts', () => {
    const a = moneyFromDecimal('10.00', 'USD', 2);
    const b = moneyFromDecimal('10.01', 'USD', 2);
    expect(moneyCmp(a, b)).toBe(-1);
    expect(moneyCmp(b, a)).toBe(1);
    expect(moneyCmp(a, a)).toBe(0);
  });
});
