import { formatPolicyNumber, type PolicyNumberConfig } from '@insuranex/policy-engine';
import { moneyFromDecimal, moneySub, moneyToDecimalString } from '@insuranex/rating-engine';
import { scaleForCurrency } from '@insuranex/coverage-engine';

export type ClaimStatus =
  | 'FNOL'
  | 'REGISTERED'
  | 'UNDER_REVIEW'
  | 'REFERRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'SETTLEMENT_PENDING'
  | 'CLOSED';

export const CLAIM_STATUS_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  FNOL: ['REGISTERED', 'REJECTED', 'CLOSED'],
  REGISTERED: ['UNDER_REVIEW', 'REFERRED', 'REJECTED', 'CLOSED'],
  UNDER_REVIEW: ['REFERRED', 'APPROVED', 'REJECTED', 'SETTLEMENT_PENDING', 'CLOSED'],
  REFERRED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED'],
  APPROVED: ['SETTLEMENT_PENDING', 'CLOSED'],
  REJECTED: ['CLOSED'],
  SETTLEMENT_PENDING: ['CLOSED'],
  CLOSED: [],
};

export function canTransitionClaimStatus(from: ClaimStatus, to: ClaimStatus): boolean {
  return (CLAIM_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function assertClaimStatusTransition(from: ClaimStatus, to: ClaimStatus): void {
  if (!canTransitionClaimStatus(from, to)) {
    throw new Error(`Invalid claim status transition ${from} → ${to}`);
  }
}

export type ClaimNumberConfig = PolicyNumberConfig;

export function formatClaimNumber(
  cfg: ClaimNumberConfig,
  nextSequence: number,
  year = new Date().getFullYear(),
): string {
  return formatPolicyNumber({ ...cfg, prefix: cfg.prefix || 'CLM' }, nextSequence, year);
}

/** Idempotency: client key or hash of policy+loss+type+amount. */
export function buildFnolKey(parts: {
  policyId: string;
  lossDateIso: string;
  lossType?: string | null;
  estimatedLoss: string;
  clientKey?: string | null;
}): string {
  if (parts.clientKey) return parts.clientKey;
  return [parts.policyId, parts.lossDateIso.slice(0, 10), parts.lossType ?? '', parts.estimatedLoss].join(':');
}

export function assertOptimisticClaimVersion(args: {
  expectedVersion: number;
  currentVersion: number;
}): void {
  if (args.expectedVersion !== args.currentVersion) {
    throw new Error('CLAIM_VERSION_CHANGED');
  }
}

export function computeReserveAdjustment(args: {
  currencyCode: string;
  oldAmount: string;
  newAmount: string;
}): { adjustment: string } {
  const scale = scaleForCurrency(args.currencyCode);
  const oldM = moneyFromDecimal(args.oldAmount, args.currencyCode, scale);
  const newM = moneyFromDecimal(args.newAmount, args.currencyCode, scale);
  return { adjustment: moneyToDecimalString(moneySub(newM, oldM)) };
}

/** AI advisory extension points — never authoritative for coverage/reserve/approval. */
export type ClaimAiExtensionPoint = {
  summarizeFnol?: unknown;
  extractDocuments?: unknown;
  triageAdvisory?: unknown;
  fraudAdvisory?: unknown;
};

export const claimAiExtensionPoint: ClaimAiExtensionPoint = {};

/** Reinsurance claim cession foundation — no settlement. */
export type ClaimReinsuranceExtensionPoint = {
  cededClaimShare?: unknown;
  recovery?: unknown;
};

export const claimReinsuranceExtensionPoint: ClaimReinsuranceExtensionPoint = {};
