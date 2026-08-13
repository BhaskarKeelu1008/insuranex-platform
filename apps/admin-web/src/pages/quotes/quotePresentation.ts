/**
 * Presentation helpers for configuration-driven Quote / Policy workspaces.
 * Maps engine keys and risk field values into business-friendly UI labels.
 * Does not perform financial calculations.
 */

export type RuntimeFieldLike = {
  fieldCode: string;
  labelKey: string;
  technicalType?: string;
  riskTypeCode?: string | null;
  required?: boolean;
  readOnly?: boolean;
};

const TITLE_FIELD_HINTS = [
  'person.fullName',
  'person.name',
  'insured.name',
  'insured.fullName',
  'traveller.name',
  'vehicle.make',
  'drone.model',
  'property.address',
  'marine.voyage',
];

const SUM_INSURED_CODES = new Set([
  'risk.sumInsured',
  'vehicle.vehicleValue',
  'vehicle.value',
  'property.buildingValue',
  'drone.value',
  'marine.cargoValue',
]);

/** Rating engine emits `quote.premium.*`; catalog uses `quotes.premium.*`. */
export function resolveMessageKey(nameKey: string): string {
  if (nameKey.startsWith('quote.premium.')) {
    return `quotes.premium.${nameKey.slice('quote.premium.'.length)}`;
  }
  return nameKey;
}

export function coverLabelKey(code: string): string {
  return `cover.${code.toLowerCase()}`;
}

export function riskTypeLabelKey(riskTypeCode: string): string {
  return `risk.${riskTypeCode.toLowerCase()}`;
}

/** Business-facing risk role labels for add-button / section titles. */
export function riskRoleLabelKey(riskTypeCode: string): string {
  const code = riskTypeCode.toUpperCase();
  const specific = `quotes.riskRole.${code}`;
  return specific;
}

export function riskRoleFallbackKey(riskTypeCode: string): string {
  return riskTypeLabelKey(riskTypeCode);
}

export function formatSequence(n: number): string {
  return String(n).padStart(2, '0');
}

function fieldValueAsText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

export function pickField(
  values: Record<string, unknown>,
  hints: string[],
): { code: string; text: string } | null {
  for (const code of hints) {
    const text = fieldValueAsText(values[code]);
    if (text) return { code, text };
  }
  return null;
}

export function resolveRiskTitle(
  values: Record<string, unknown>,
  displayName: string,
  riskTypeCode: string,
  sequence: number,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const titled = pickField(values, TITLE_FIELD_HINTS);
  if (titled) {
    // vehicle.make alone — try append model
    if (titled.code === 'vehicle.make') {
      const model = fieldValueAsText(values['vehicle.model']);
      return model ? `${titled.text} ${model}` : titled.text;
    }
    return titled.text;
  }

  // Prefer any non-technical string field over raw codes
  for (const [code, raw] of Object.entries(values)) {
    if (SUM_INSURED_CODES.has(code)) continue;
    if (code.toLowerCase().includes('suminsured')) continue;
    const text = fieldValueAsText(raw);
    if (text && text.length >= 2 && text !== riskTypeCode) return text;
  }

  const cleaned = displayName?.trim();
  if (cleaned && cleaned !== riskTypeCode && !cleaned.startsWith(`${riskTypeCode} `)) {
    return cleaned;
  }

  const roleKey = riskRoleLabelKey(riskTypeCode);
  const role = t(roleKey);
  const label = role === roleKey ? t(riskRoleFallbackKey(riskTypeCode)) : role;
  return `${label} ${formatSequence(sequence)}`;
}

export function resolveRiskSubtitle(
  values: Record<string, unknown>,
  runtimeFields: RuntimeFieldLike[],
  t: (key: string) => string,
  formatMoney: (amount: string | number | null | undefined) => string,
): string {
  const parts: string[] = [];
  const relationship = pickField(values, ['person.relationship', 'insured.relationship']);
  if (relationship) parts.push(relationship.text);

  const dob = pickField(values, ['person.dateOfBirth', 'person.dob']);
  if (dob) parts.push(`${t('quotes.field.dob')} ${dob.text}`);

  const reg = pickField(values, ['vehicle.registrationNumber']);
  if (reg) parts.push(reg.text);

  const year = pickField(values, ['vehicle.manufactureYear']);
  if (year) parts.push(year.text);

  const serial = pickField(values, ['drone.serialNumber']);
  if (serial) parts.push(serial.text);

  const sum = resolveSumInsuredDisplay(values);
  if (sum && parts.length < 3) {
    parts.push(`${t('quotes.coverage.sumInsured')}: ${formatMoney(sum)}`);
  }

  if (parts.length) return parts.join(' · ');

  // Fall back to first few configured field labels with values
  const snippets: string[] = [];
  for (const field of runtimeFields) {
    const text = fieldValueAsText(values[field.fieldCode]);
    if (!text) continue;
    if (SUM_INSURED_CODES.has(field.fieldCode)) {
      snippets.push(`${t(field.labelKey)}: ${formatMoney(text)}`);
    } else {
      snippets.push(text);
    }
    if (snippets.length >= 2) break;
  }
  return snippets.join(' · ');
}

export function resolveSumInsuredDisplay(values: Record<string, unknown>): string | null {
  for (const code of Array.from(SUM_INSURED_CODES)) {
    const text = fieldValueAsText(values[code]);
    if (text) return text;
  }
  for (const [code, raw] of Object.entries(values)) {
    if (code.toLowerCase().includes('suminsured') || code.toLowerCase().includes('value')) {
      const text = fieldValueAsText(raw);
      if (text && /^-?\d+(\.\d+)?$/.test(text)) return text;
    }
  }
  return null;
}

export function deriveRiskDisplayName(
  values: Record<string, unknown>,
  riskTypeCode: string,
  sequence: number,
): string {
  const titled = pickField(values, TITLE_FIELD_HINTS);
  if (titled) {
    if (titled.code === 'vehicle.make') {
      const model = fieldValueAsText(values['vehicle.model']);
      return model ? `${titled.text} ${model}` : titled.text;
    }
    return titled.text;
  }
  return `${riskTypeCode} ${formatSequence(sequence)}`;
}

/** Parse engine money strings for display formatting only — not for calculations. */
export function parseMoneyForDisplay(value: string | number | null | undefined): number {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export const QUOTE_LIFECYCLE: string[] = [
  'DRAFT',
  'RATED',
  'REFERRED',
  'APPROVAL_PENDING',
  'APPROVED',
  'CONVERTED',
];

export function lifecycleStepsForStatus(status: string): string[] {
  if (status === 'DECLINED' || status === 'EXPIRED') {
    return [...QUOTE_LIFECYCLE.slice(0, 2), status];
  }
  return QUOTE_LIFECYCLE;
}
