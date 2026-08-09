import type { QuoteConfigSnapshot, QuoteStatus } from '@insuranex/quote-engine';

export type PolicyStatus = 'DRAFT' | 'PENDING_ISSUANCE' | 'ISSUED' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';

/** Policy business lifecycle — separate from configuration lifecycle. */
export const POLICY_STATUS_TRANSITIONS: Record<PolicyStatus, PolicyStatus[]> = {
  DRAFT: ['PENDING_ISSUANCE', 'CANCELLED'],
  PENDING_ISSUANCE: ['ISSUED', 'CANCELLED'],
  ISSUED: ['ACTIVE', 'CANCELLED', 'EXPIRED'],
  ACTIVE: ['EXPIRED', 'CANCELLED'],
  EXPIRED: [],
  CANCELLED: [],
};

export function canTransitionPolicyStatus(from: PolicyStatus, to: PolicyStatus): boolean {
  return (POLICY_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function assertPolicyStatusTransition(from: PolicyStatus, to: PolicyStatus): void {
  if (!canTransitionPolicyStatus(from, to)) {
    throw new Error(`Invalid policy status transition ${from} → ${to}`);
  }
}

export type PolicyNumberConfig = {
  prefix: string;
  includeYear: boolean;
  padding: number;
  yearKey?: number | null;
  lastSequence: number;
  channelCode?: string | null;
};

export function formatPolicyNumber(
  cfg: PolicyNumberConfig,
  nextSequence: number,
  year = new Date().getFullYear(),
): string {
  const seq = String(nextSequence).padStart(Math.max(1, cfg.padding), '0');
  const parts = [cfg.prefix];
  if (cfg.includeYear) parts.push(String(year));
  if (cfg.channelCode) parts.push(cfg.channelCode);
  parts.push(seq);
  return parts.join('-');
}

/** Idempotency key: one policy per tenant quote version. */
export function buildIssuanceKey(quoteId: string, quoteVersionId: string): string {
  return `${quoteId}:${quoteVersionId}`;
}

export type IssuanceEligibilityIssue = {
  code: string;
  messageKey: string;
  params?: Record<string, unknown>;
};

export type QuoteIssuanceInput = {
  quoteStatus: QuoteStatus | string;
  quoteExpiryDate?: Date | string | null;
  customerDisplayName?: string | null;
  productVersionId?: string | null;
  risksCount: number;
  selectedCoversCount: number;
  mandatoryCoversMissing: number;
  hasPremium: boolean;
  pendingApprovals: number;
  asOf?: Date;
};

export function evaluateIssuanceEligibility(input: QuoteIssuanceInput): IssuanceEligibilityIssue[] {
  const issues: IssuanceEligibilityIssue[] = [];
  const asOf = input.asOf ?? new Date();

  if (input.quoteStatus !== 'APPROVED') {
    issues.push({
      code: 'QUOTE_NOT_APPROVED',
      messageKey: 'policy.eligibility.quote_not_approved',
      params: { status: input.quoteStatus },
    });
  }

  if (input.quoteExpiryDate) {
    const expiry = new Date(input.quoteExpiryDate);
    if (!Number.isNaN(expiry.getTime()) && expiry < asOf) {
      issues.push({
        code: 'QUOTE_EXPIRED',
        messageKey: 'policy.eligibility.quote_expired',
      });
    }
  }

  if (!input.productVersionId) {
    issues.push({
      code: 'PRODUCT_VERSION_MISSING',
      messageKey: 'policy.eligibility.product_version_missing',
    });
  }

  if (!input.customerDisplayName?.trim()) {
    issues.push({
      code: 'CUSTOMER_REQUIRED',
      messageKey: 'policy.eligibility.customer_required',
    });
  }

  if (input.risksCount < 1) {
    issues.push({
      code: 'RISK_REQUIRED',
      messageKey: 'policy.eligibility.risk_required',
    });
  }

  if (input.selectedCoversCount < 1) {
    issues.push({
      code: 'COVER_REQUIRED',
      messageKey: 'policy.eligibility.cover_required',
    });
  }

  if (input.mandatoryCoversMissing > 0) {
    issues.push({
      code: 'MANDATORY_COVER_MISSING',
      messageKey: 'policy.eligibility.mandatory_cover_missing',
      params: { count: input.mandatoryCoversMissing },
    });
  }

  if (!input.hasPremium) {
    issues.push({
      code: 'PREMIUM_REQUIRED',
      messageKey: 'policy.eligibility.premium_required',
    });
  }

  if (input.pendingApprovals > 0) {
    issues.push({
      code: 'APPROVAL_PENDING',
      messageKey: 'policy.eligibility.approval_pending',
    });
  }

  return issues;
}

export type PolicyIssuanceSnapshot = {
  schemaVersion: 1;
  issuedAt: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  quote: {
    id: string;
    quoteNumber: string;
    versionId: string;
    versionNumber: number;
    status: string;
  };
  customer: {
    id: string | null;
    displayName: string;
    partyType?: string;
  };
  product: {
    id: string;
    code?: string;
    nameKey?: string;
    versionId: string;
  };
  quoteConfigSnapshot: QuoteConfigSnapshot | Record<string, unknown>;
  inputSnapshot: Record<string, unknown>;
  calculationTrace: Record<string, unknown>;
  ruleResult: Record<string, unknown>;
  risks: Array<Record<string, unknown>>;
  covers: Array<Record<string, unknown>>;
  premiumComponents: Array<Record<string, unknown>>;
  totals: {
    totalPremium: string;
    totalTax: string;
    totalFees: string;
    totalPayable: string;
  };
};

export function buildPolicyIssuanceSnapshot(input: {
  issuedAt?: Date;
  currencyCode: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  quote: PolicyIssuanceSnapshot['quote'];
  customer: PolicyIssuanceSnapshot['customer'];
  product: PolicyIssuanceSnapshot['product'];
  quoteConfigSnapshot: QuoteConfigSnapshot | Record<string, unknown>;
  inputSnapshot: Record<string, unknown>;
  calculationTrace: Record<string, unknown>;
  ruleResult: Record<string, unknown>;
  risks: Array<Record<string, unknown>>;
  covers: Array<Record<string, unknown>>;
  premiumComponents: Array<Record<string, unknown>>;
  totals: PolicyIssuanceSnapshot['totals'];
}): PolicyIssuanceSnapshot {
  return {
    schemaVersion: 1,
    issuedAt: (input.issuedAt ?? new Date()).toISOString(),
    currencyCode: input.currencyCode,
    effectiveFrom: input.effectiveFrom.toISOString(),
    effectiveTo: input.effectiveTo?.toISOString() ?? null,
    quote: input.quote,
    customer: input.customer,
    product: input.product,
    quoteConfigSnapshot: input.quoteConfigSnapshot,
    inputSnapshot: input.inputSnapshot,
    calculationTrace: input.calculationTrace,
    ruleResult: input.ruleResult,
    risks: input.risks,
    covers: input.covers,
    premiumComponents: input.premiumComponents,
    totals: input.totals,
  };
}

/** AI advisory extension — never authoritative for issuance. */
export type PolicyAiExtensionPoint = {
  summarizePolicy?: (payload: Record<string, unknown>) => Promise<string>;
  explainDocument?: (payload: Record<string, unknown>) => Promise<string>;
};

export const policyAiExtensionPoint: PolicyAiExtensionPoint = {};
