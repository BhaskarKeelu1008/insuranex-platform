/**
 * Deterministic money arithmetic using integer minor units.
 * Never uses IEEE-754 floating point for financial calculation.
 *
 * Precision: amounts stored as decimal strings.
 * Scale: per-currency decimal places (e.g. VND=0, USD=2).
 * Rounding: HALF_UP (bankers not used for premium foundation).
 */

export type RoundingMode = 'HALF_UP' | 'FLOOR' | 'CEIL';

export type Money = {
  /** Minor-unit integer as string (e.g. cents). */
  minor: bigint;
  scale: number;
  currencyCode: string;
};

function pow10(scale: number): bigint {
  let n = 1n;
  for (let i = 0; i < scale; i++) n *= 10n;
  return n;
}

function parseToMinor(amount: string | number, scale: number, rounding: RoundingMode = 'HALF_UP'): bigint {
  const raw = typeof amount === 'number' ? String(amount) : amount.trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid money amount: ${raw}`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const factor = pow10(scale);
  let minor = BigInt(wholePart) * factor;
  if (fracPart.length <= scale) {
    const padded = fracPart.padEnd(scale, '0');
    minor += BigInt(padded || '0');
  } else {
    const keep = fracPart.slice(0, scale);
    const rest = fracPart.slice(scale);
    minor += BigInt(keep);
    const firstExtra = Number(rest[0] ?? '0');
    if (rounding === 'CEIL' && !negative && rest.replace(/0/g, '') !== '') {
      minor += 1n;
    } else if (rounding === 'FLOOR' && negative && rest.replace(/0/g, '') !== '') {
      minor += 1n;
    } else if (rounding === 'HALF_UP' && firstExtra >= 5) {
      minor += 1n;
    }
  }
  return negative ? -minor : minor;
}

export function moneyFromDecimal(
  amount: string | number,
  currencyCode: string,
  scale: number,
  rounding: RoundingMode = 'HALF_UP',
): Money {
  return {
    minor: parseToMinor(amount, scale, rounding),
    scale,
    currencyCode,
  };
}

export function moneyZero(currencyCode: string, scale: number): Money {
  return { minor: 0n, scale, currencyCode };
}

export function moneyToDecimalString(money: Money): string {
  const negative = money.minor < 0n;
  const abs = negative ? -money.minor : money.minor;
  const factor = pow10(money.scale);
  const whole = abs / factor;
  const frac = abs % factor;
  const fracStr = money.scale === 0 ? '' : `.${frac.toString().padStart(money.scale, '0')}`;
  return `${negative ? '-' : ''}${whole.toString()}${fracStr}`;
}

export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currencyCode !== b.currencyCode || a.scale !== b.scale) {
    throw new Error('Currency/scale mismatch in money operation');
  }
}

export function moneyAdd(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { ...a, minor: a.minor + b.minor };
}

export function moneySub(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { ...a, minor: a.minor - b.minor };
}

/** Multiply money by a decimal rate string (e.g. "0.012"), round HALF_UP to money scale. */
export function moneyMulRate(money: Money, rate: string, rounding: RoundingMode = 'HALF_UP'): Money {
  const rateScale = Math.max(6, (rate.split('.')[1] ?? '').length);
  const rateMinor = parseToMinor(rate, rateScale, rounding);
  const product = money.minor * rateMinor;
  const divisor = pow10(rateScale);
  let result = product / divisor;
  const rem = product % divisor;
  if (rounding === 'HALF_UP') {
    const half = divisor / 2n;
    if (rem < 0n ? -rem >= half : rem >= half) {
      result += product < 0n ? -1n : 1n;
    }
  } else if (rounding === 'CEIL' && rem !== 0n && product > 0n) {
    result += 1n;
  } else if (rounding === 'FLOOR' && rem !== 0n && product < 0n) {
    result -= 1n;
  }
  return { ...money, minor: result };
}

/** ISO-4217 minor-unit scale used across InsuraNex engines. */
export function currencyScale(currencyCode: string, override?: number): number {
  if (typeof override === 'number') return override;
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function moneyIsZero(money: Money): boolean {
  return money.minor === 0n;
}

/** Compare two money values: -1 / 0 / 1. */
export function moneyCmp(a: Money, b: Money): number {
  assertSameCurrency(a, b);
  if (a.minor < b.minor) return -1;
  if (a.minor > b.minor) return 1;
  return 0;
}

/** Absolute value of a money amount. */
export function moneyAbs(money: Money): Money {
  return { ...money, minor: money.minor < 0n ? -money.minor : money.minor };
}

/** True when decimal amount is non-zero for the currency. */
export function decimalIsNonZero(amount: string | number | null | undefined, currencyCode: string): boolean {
  if (amount == null || amount === '') return false;
  return !moneyIsZero(moneyFromDecimal(String(amount), currencyCode, currencyScale(currencyCode)));
}

/** True when decimal amount is strictly negative for the currency. */
export function decimalIsNegative(amount: string | number | null | undefined, currencyCode: string): boolean {
  if (amount == null || amount === '') return false;
  return moneyFromDecimal(String(amount), currencyCode, currencyScale(currencyCode)).minor < 0n;
}
