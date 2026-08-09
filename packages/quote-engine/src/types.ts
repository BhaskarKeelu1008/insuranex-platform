import type { ProductSnapshot } from '@insuranex/product-engine';
import type { PricingConfig, PricingResult } from '@insuranex/rating-engine';
import type { BusinessRuleDefinition, RuleExecutionResult } from '@insuranex/rule-engine';

export type QuoteStatus =
  | 'DRAFT'
  | 'RATED'
  | 'REFERRED'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CONVERTED';

/** Quote business status transitions — separate from configuration lifecycle. */
export const QUOTE_STATUS_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  DRAFT: ['RATED', 'REFERRED', 'APPROVAL_PENDING', 'DECLINED', 'EXPIRED'],
  RATED: ['DRAFT', 'REFERRED', 'APPROVAL_PENDING', 'APPROVED', 'DECLINED', 'EXPIRED'],
  REFERRED: ['DRAFT', 'APPROVAL_PENDING', 'APPROVED', 'DECLINED', 'EXPIRED'],
  APPROVAL_PENDING: ['APPROVED', 'DECLINED', 'DRAFT'],
  APPROVED: ['CONVERTED', 'EXPIRED'],
  DECLINED: [],
  EXPIRED: [],
  CONVERTED: [],
};

export function assertQuoteStatusTransition(from: QuoteStatus, to: QuoteStatus): void {
  const allowed = QUOTE_STATUS_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new Error(`Invalid quote status transition ${from} → ${to}`);
  }
}

export function canTransitionQuoteStatus(from: QuoteStatus, to: QuoteStatus): boolean {
  return (QUOTE_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export type QuoteNumberConfig = {
  prefix: string;
  includeYear: boolean;
  padding: number;
  yearKey?: number | null;
  lastSequence: number;
};

export function formatQuoteNumber(cfg: QuoteNumberConfig, nextSequence: number, year = new Date().getFullYear()): string {
  const seq = String(nextSequence).padStart(Math.max(1, cfg.padding), '0');
  if (cfg.includeYear) {
    return `${cfg.prefix}-${year}-${seq}`;
  }
  return `${cfg.prefix}-${seq}`;
}

export type QuoteValidationIssue = {
  fieldKey?: string;
  section?: string;
  messageCode: string;
  messageKey: string;
  params?: Record<string, unknown>;
};

export type QuoteFieldDefinition = {
  fieldCode: string;
  section: string;
  required: boolean;
  technicalType?: string;
  min?: number;
  max?: number;
};

export type QuoteCoverSelection = {
  coverCode: string;
  mandatory: boolean;
  selected: boolean;
  assignmentKind: string;
};

export type QuoteRiskInput = {
  riskTypeCode: string;
  sequence: number;
  displayName?: string;
  fieldValues: Record<string, unknown>;
};

export function validateQuoteInputs(input: {
  customerDisplayName?: string;
  currencyCode?: string;
  supportedCurrencies?: string[];
  productBusinessStatus?: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  asOf?: Date;
  fields: QuoteFieldDefinition[];
  values: Record<string, unknown>;
  covers: QuoteCoverSelection[];
  risks: QuoteRiskInput[];
}): QuoteValidationIssue[] {
  const issues: QuoteValidationIssue[] = [];
  const asOf = input.asOf ?? new Date();

  if (!input.customerDisplayName?.trim()) {
    issues.push({
      fieldKey: 'customer.displayName',
      section: 'customer',
      messageCode: 'FIELD_REQUIRED',
      messageKey: 'validation.required',
      params: { field: 'customer.displayName' },
    });
  }

  if (!input.currencyCode) {
    issues.push({
      fieldKey: 'currencyCode',
      section: 'header',
      messageCode: 'FIELD_REQUIRED',
      messageKey: 'validation.required',
      params: { field: 'currencyCode' },
    });
  } else if (input.supportedCurrencies?.length && !input.supportedCurrencies.includes(input.currencyCode)) {
    issues.push({
      fieldKey: 'currencyCode',
      section: 'header',
      messageCode: 'CURRENCY_UNSUPPORTED',
      messageKey: 'validation.currency_unsupported',
      params: { currency: input.currencyCode },
    });
  }

  if (input.productBusinessStatus && input.productBusinessStatus !== 'ACTIVE' && input.productBusinessStatus !== 'DRAFT') {
    issues.push({
      section: 'product',
      messageCode: 'PRODUCT_INACTIVE',
      messageKey: 'validation.product_inactive',
    });
  }

  if (input.effectiveFrom && new Date(input.effectiveFrom) > asOf) {
    issues.push({
      section: 'product',
      messageCode: 'PRODUCT_NOT_EFFECTIVE',
      messageKey: 'validation.product_not_effective',
    });
  }
  if (input.effectiveTo && new Date(input.effectiveTo) < asOf) {
    issues.push({
      section: 'product',
      messageCode: 'PRODUCT_EXPIRED',
      messageKey: 'validation.product_expired',
    });
  }

  if (!input.risks.length) {
    issues.push({
      section: 'risk',
      messageCode: 'RISK_REQUIRED',
      messageKey: 'validation.risk_required',
    });
  }

  for (const field of input.fields) {
    const value = input.values[field.fieldCode];
    const empty = value === undefined || value === null || value === '';
    if (field.required && empty) {
      issues.push({
        fieldKey: field.fieldCode,
        section: field.section,
        messageCode: 'FIELD_REQUIRED',
        messageKey: 'validation.required',
        params: { field: field.fieldCode },
      });
      continue;
    }
    if (empty) continue;
    if (
      (field.technicalType === 'NUMBER' ||
        field.technicalType === 'INTEGER' ||
        field.technicalType === 'DECIMAL' ||
        field.technicalType === 'CURRENCY') &&
      typeof value !== 'number' &&
      (typeof value !== 'string' || Number.isNaN(Number(value)))
    ) {
      issues.push({
        fieldKey: field.fieldCode,
        section: field.section,
        messageCode: 'FIELD_TYPE',
        messageKey: 'validation.type_number',
        params: { field: field.fieldCode },
      });
    }
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isNaN(num)) {
      if (typeof field.min === 'number' && num < field.min) {
        issues.push({
          fieldKey: field.fieldCode,
          section: field.section,
          messageCode: 'FIELD_MIN',
          messageKey: 'validation.min',
          params: { field: field.fieldCode, min: field.min },
        });
      }
      if (typeof field.max === 'number' && num > field.max) {
        issues.push({
          fieldKey: field.fieldCode,
          section: field.section,
          messageCode: 'FIELD_MAX',
          messageKey: 'validation.max',
          params: { field: field.fieldCode, max: field.max },
        });
      }
    }
  }

  for (const cover of input.covers) {
    if (cover.mandatory && !cover.selected) {
      issues.push({
        fieldKey: `cover.${cover.coverCode}`,
        section: 'covers',
        messageCode: 'COVER_MANDATORY',
        messageKey: 'validation.cover_mandatory',
        params: { cover: cover.coverCode },
      });
    }
  }

  return issues;
}

export type QuoteConfigSnapshot = {
  schemaVersion: 1;
  productVersionId: string;
  productSnapshot: ProductSnapshot;
  pricingConfig: PricingConfig;
  rules: BusinessRuleDefinition[];
  currencyCode: string;
  capturedAt: string;
};

export function buildQuoteConfigSnapshot(input: {
  productVersionId: string;
  productSnapshot: ProductSnapshot;
  pricingConfig?: PricingConfig;
  rules: BusinessRuleDefinition[];
  currencyCode: string;
}): QuoteConfigSnapshot {
  return {
    schemaVersion: 1,
    productVersionId: input.productVersionId,
    productSnapshot: input.productSnapshot,
    pricingConfig: input.pricingConfig ?? (input.productSnapshot.product.pricingConfig as PricingConfig),
    rules: input.rules,
    currencyCode: input.currencyCode,
    capturedAt: new Date().toISOString(),
  };
}

export function mapRuleOutcomeToQuoteStatus(outcome: RuleExecutionResult['outcome']): QuoteStatus | null {
  switch (outcome) {
    case 'REJECT':
      return 'DECLINED';
    case 'REFER':
      return 'REFERRED';
    case 'REQUIRE_APPROVAL':
      return 'APPROVAL_PENDING';
    default:
      return null;
  }
}

export function resolveSumInsured(
  values: Record<string, unknown>,
  fieldCode = 'risk.sumInsured',
): string {
  const raw = values[fieldCode];
  if (raw === undefined || raw === null || raw === '') return '0';
  return String(raw);
}

export type QuoteRuntimeField = {
  fieldCode: string;
  section: string;
  displayOrder: number;
  required: boolean;
  readOnly: boolean;
  visible: boolean;
  defaultValue: string | null;
  labelKey: string;
  technicalType?: string;
  riskTypeCode?: string | null;
};

/**
 * Build runtime field list from published product snapshot assignments.
 * Generic — no product-specific branching.
 */
export function resolveQuoteRuntimeFields(
  snapshot: ProductSnapshot,
  fieldMeta: Record<string, { labelKey?: string; technicalType?: string; required?: boolean }>,
  opts?: { subClassId?: string | null; riskTypeIds?: string[] },
): QuoteRuntimeField[] {
  const riskTypeIds = new Set(opts?.riskTypeIds ?? snapshot.risks.map((r) => r.riskTypeId));
  const fields: QuoteRuntimeField[] = [];

  for (const asn of snapshot.fieldAssignments) {
    if (asn.targetType === 'SUB_CLASS' && opts?.subClassId && asn.targetId !== opts.subClassId) continue;
    if (asn.targetType === 'RISK_TYPE' && !riskTypeIds.has(asn.targetId)) continue;
    if (asn.targetType === 'COVER') continue;

    const code = asn.fieldCode ?? asn.fieldItemId;
    const meta = fieldMeta[code] ?? fieldMeta[asn.fieldItemId] ?? {};
    const required = asn.required ?? meta.required ?? false;
    const readOnly = asn.readOnly ?? false;
    const visible = asn.visible ?? true;
    if (!visible) continue;

    const risk = snapshot.risks.find((r) => r.riskTypeId === asn.targetId);
    fields.push({
      fieldCode: code,
      section: asn.section,
      displayOrder: asn.displayOrder,
      required,
      readOnly,
      visible,
      defaultValue: asn.defaultValue,
      labelKey: meta.labelKey ?? `field.${code}.label`,
      technicalType: meta.technicalType,
      riskTypeCode: asn.targetType === 'RISK_TYPE' ? risk?.riskTypeCode ?? null : null,
    });
  }

  return fields.sort((a, b) => a.displayOrder - b.displayOrder || a.fieldCode.localeCompare(b.fieldCode));
}

export type QuoteAiExtensionPoint = {
  /** Future AI Gateway hooks — advisory only; never authoritative for premium/rules. */
  summarizeQuote?: (payload: Record<string, unknown>) => Promise<string>;
  explainRisk?: (payload: Record<string, unknown>) => Promise<string>;
  detectMissingInformation?: (payload: Record<string, unknown>) => Promise<string[]>;
  suggestUnderwriting?: (payload: Record<string, unknown>) => Promise<string>;
};

export const quoteAiExtensionPoint: QuoteAiExtensionPoint = {};

export type QuoteCalculationBundle = {
  pricing: PricingResult;
  rules: RuleExecutionResult;
  suggestedStatus: QuoteStatus;
};
