import { formatPolicyNumber, type PolicyNumberConfig } from '@insuranex/policy-engine';
import { moneyFromDecimal, moneySub, moneyToDecimalString } from '@insuranex/rating-engine';

export type PaymentStatus =
  | 'REQUESTED'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED';

export const PAYMENT_STATUS_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  REQUESTED: ['APPROVAL_PENDING', 'APPROVED', 'CANCELLED'],
  APPROVAL_PENDING: ['APPROVED', 'CANCELLED'],
  APPROVED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SUCCESS', 'FAILED'],
  SUCCESS: [],
  FAILED: ['REQUESTED', 'CANCELLED'],
  CANCELLED: [],
};

export function canTransitionPaymentStatus(from: PaymentStatus, to: PaymentStatus): boolean {
  return (PAYMENT_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function assertPaymentStatusTransition(from: PaymentStatus, to: PaymentStatus): void {
  if (!canTransitionPaymentStatus(from, to)) {
    throw new Error(`Invalid payment status transition ${from} → ${to}`);
  }
}

export type PaymentNumberConfig = PolicyNumberConfig;

export function formatPaymentNumber(
  cfg: PaymentNumberConfig,
  nextSequence: number,
  year = new Date().getFullYear(),
): string {
  return formatPolicyNumber({ ...cfg, prefix: cfg.prefix || 'PAY' }, nextSequence, year);
}

export function buildPaymentIdempotencyKey(parts: {
  settlementVersionId: string;
  clientKey?: string | null;
  amount: string;
}): string {
  if (parts.clientKey) return `${parts.settlementVersionId}:${parts.clientKey}`;
  return `${parts.settlementVersionId}:${parts.amount}`;
}

export function scaleForCurrency(currencyCode: string): number {
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function assertPaymentWithinRemaining(args: {
  currencyCode: string;
  approvedAmount: string;
  alreadyPaidAmount: string;
  requestAmount: string;
}): { remaining: string } {
  const scale = scaleForCurrency(args.currencyCode);
  const approved = moneyFromDecimal(args.approvedAmount, args.currencyCode, scale);
  const paid = moneyFromDecimal(args.alreadyPaidAmount, args.currencyCode, scale);
  const request = moneyFromDecimal(args.requestAmount, args.currencyCode, scale);
  const remaining = moneySub(approved, paid);
  if (request.minor <= 0n) {
    throw new Error('PAYMENT_AMOUNT_INVALID');
  }
  if (request.minor > remaining.minor) {
    throw new Error('PAYMENT_AMOUNT_EXCEEDS_REMAINING');
  }
  return { remaining: moneyToDecimalString(remaining) };
}

export function deriveSettlementPaymentStatus(args: {
  currencyCode: string;
  approvedAmount: string;
  paidAmount: string;
}): 'APPROVED' | 'PARTIALLY_PAID' | 'PAID' {
  const scale = scaleForCurrency(args.currencyCode);
  const approved = moneyFromDecimal(args.approvedAmount, args.currencyCode, scale);
  const paid = moneyFromDecimal(args.paidAmount, args.currencyCode, scale);
  if (paid.minor <= 0n) return 'APPROVED';
  if (paid.minor >= approved.minor) return 'PAID';
  return 'PARTIALLY_PAID';
}

export type PaymentAiExtensionPoint = {
  draftPaymentAdvice?: unknown;
  anomalyAdvisory?: unknown;
};

export const paymentAiExtensionPoint: PaymentAiExtensionPoint = {};
