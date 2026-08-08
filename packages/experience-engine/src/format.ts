import type { CurrencyPresentation, DateFormatConfig, NumberFormatConfig } from './types';

/**
 * Timestamps: persist UTC. Render using ExperienceContext.timezone
 * (tenant default; future user preference overrides tenant).
 * Never silently mix browser timezone unless explicitly chosen later.
 */

export function formatNumber(
  value: number,
  locale: string,
  config?: Partial<NumberFormatConfig>,
): string {
  if (!Number.isFinite(value)) return String(value);

  const decimalPlaces = config?.decimalPlaces;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces ?? 20,
  }).format(value);

  if (!config?.decimalSeparator && !config?.thousandSeparator) {
    return formatted;
  }

  // When custom separators are provided, rebuild from parts.
  const parts = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimalPlaces ?? 0,
    maximumFractionDigits: decimalPlaces ?? 20,
    useGrouping: true,
  }).formatToParts(value);

  const thousand = config.thousandSeparator ?? ',';
  const decimal = config.decimalSeparator ?? '.';

  return parts
    .map((part) => {
      if (part.type === 'group') return thousand;
      if (part.type === 'decimal') return decimal;
      return part.value;
    })
    .join('');
}

export function formatCurrency(
  value: number,
  locale: string,
  currency: CurrencyPresentation,
): string {
  if (!Number.isFinite(value)) return String(value);

  const rounded = round(value, currency.decimalPlaces, currency.roundingMode);
  const amount = formatNumber(rounded, locale, {
    decimalPlaces: currency.decimalPlaces,
    decimalSeparator: currency.decimalSeparator,
    thousandSeparator: currency.thousandSeparator,
  });

  return currency.position === 'before'
    ? `${currency.symbol}${amount}`
    : `${amount} ${currency.symbol}`;
}

export function formatDate(
  value: Date | string,
  locale: string,
  timezone: string,
  config?: DateFormatConfig,
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);

  const dateStyle = config?.dateStyle === 'locale' || !config?.dateStyle ? 'short' : config.dateStyle;
  return new Intl.DateTimeFormat(locale, {
    dateStyle,
    timeZone: timezone,
  }).format(date);
}

export function formatDateTime(
  value: Date | string,
  locale: string,
  timezone: string,
  config?: DateFormatConfig,
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);

  const dateStyle = config?.dateStyle === 'locale' || !config?.dateStyle ? 'short' : config.dateStyle;
  const timeStyle = config?.timeStyle ?? 'short';
  return new Intl.DateTimeFormat(locale, {
    dateStyle,
    timeStyle,
    timeZone: timezone,
  }).format(date);
}

function round(
  value: number,
  decimalPlaces: number,
  mode: CurrencyPresentation['roundingMode'],
): number {
  const factor = 10 ** decimalPlaces;
  const scaled = value * factor;
  switch (mode) {
    case 'floor':
      return Math.floor(scaled) / factor;
    case 'ceil':
      return Math.ceil(scaled) / factor;
    case 'half-even': {
      const floored = Math.floor(scaled);
      const diff = scaled - floored;
      if (diff > 0.5) return (floored + 1) / factor;
      if (diff < 0.5) return floored / factor;
      return (floored % 2 === 0 ? floored : floored + 1) / factor;
    }
    case 'half-up':
    default:
      return Math.round(scaled) / factor;
  }
}

export const DEFAULT_CURRENCY_USD: CurrencyPresentation = {
  currencyCode: 'USD',
  symbol: '$',
  decimalPlaces: 2,
  decimalSeparator: '.',
  thousandSeparator: ',',
  position: 'before',
  roundingMode: 'half-up',
};

export const DEFAULT_CURRENCY_VND: CurrencyPresentation = {
  currencyCode: 'VND',
  symbol: '₫',
  decimalPlaces: 0,
  decimalSeparator: ',',
  thousandSeparator: '.',
  position: 'after',
  roundingMode: 'half-up',
};
