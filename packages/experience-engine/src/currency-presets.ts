import type { CurrencyPresentation } from './types';

/** Shared currency presets for Experience configuration (not hard-coded UI branches). */
export const CURRENCY_PRESETS: Record<string, CurrencyPresentation> = {
  USD: {
    currencyCode: 'USD',
    symbol: '$',
    decimalPlaces: 2,
    decimalSeparator: '.',
    thousandSeparator: ',',
    position: 'before',
    roundingMode: 'half-up',
  },
  VND: {
    currencyCode: 'VND',
    symbol: '₫',
    decimalPlaces: 0,
    decimalSeparator: ',',
    thousandSeparator: '.',
    position: 'after',
    roundingMode: 'half-up',
  },
  INR: {
    currencyCode: 'INR',
    symbol: '₹',
    decimalPlaces: 2,
    decimalSeparator: '.',
    thousandSeparator: ',',
    position: 'before',
    roundingMode: 'half-up',
  },
  CNY: {
    currencyCode: 'CNY',
    symbol: '¥',
    decimalPlaces: 2,
    decimalSeparator: '.',
    thousandSeparator: ',',
    position: 'before',
    roundingMode: 'half-up',
  },
};

export function resolveCurrencyPreset(code: string): CurrencyPresentation {
  return CURRENCY_PRESETS[code] ?? { ...CURRENCY_PRESETS.USD!, currencyCode: code };
}
