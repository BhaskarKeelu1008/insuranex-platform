/**
 * Phase 13 — Commission engine: rule selection, basis, %, fixed, tiers, splits, overrides.
 * Deterministic money via rating-engine. No product-specific commission code.
 */
import {
  currencyScale,
  moneyAdd,
  moneyCmp,
  moneyFromDecimal,
  moneyMulRate,
  moneySub,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';

export type CommissionBasis =
  | 'GROSS_PREMIUM'
  | 'NET_PREMIUM'
  | 'PREMIUM_AFTER_DISCOUNT'
  | 'PREMIUM_AFTER_TAX'
  | 'FIXED_AMOUNT';

export type CommissionTransactionType = 'EARNED' | 'ADJUSTMENT' | 'REVERSAL' | 'REFUND';

export type CommissionRuleDefinition = {
  match?: Record<string, string | number | boolean | null>;
  basis: CommissionBasis;
  /** Decimal rate e.g. "0.10" for 10% — ignored when FIXED_AMOUNT or tiered */
  rate?: string;
  fixedAmount?: string;
  /** Optional max total distribution rate validation (e.g. "0.20") */
  maxTotalRate?: string;
  tiers?: Array<{
    minAmount: string;
    maxAmount?: string | null;
    rate?: string;
    fixedAmount?: string;
  }>;
  /** Default split roles when callers do not pass explicit splits */
  splits?: Array<{ producerRole: string; shareRate: string }>;
  /** Hierarchy override rates (foundation) — applied on top of primary share */
  overrides?: Array<{ role: string; rate: string }>;
};

export type PremiumInputs = {
  currencyCode: string;
  grossPremium: string;
  netPremium?: string;
  premiumAfterDiscount?: string;
  premiumAfterTax?: string;
};

export type ProducerSplitInput = {
  producerId: string;
  producerCode?: string;
  producerRole?: string;
  shareRate: string;
};

export type CommissionComponentResult = {
  producerId: string;
  producerRole: string;
  componentType: 'SHARE' | 'OVERRIDE';
  shareRate: string;
  amount: string;
  sequence: number;
};

export type CommissionCalculationResult = {
  basis: CommissionBasis;
  basisAmount: string;
  rate: string | null;
  commissionAmount: string;
  currencyCode: string;
  components: CommissionComponentResult[];
  trace: Record<string, unknown>;
};

function scaleForCurrency(currencyCode: string): number {
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function selectHistoricalCommissionVersion<
  T extends {
    status: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    versionNumber: number;
  },
>(versions: T[], asOf: Date): T | null {
  const eligible = versions
    .filter((v) => v.status === 'PUBLISHED')
    .filter((v) => v.effectiveFrom <= asOf)
    .filter((v) => !v.effectiveTo || v.effectiveTo >= asOf)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return eligible[0] ?? null;
}

export function matchCommissionDefinition(
  definition: CommissionRuleDefinition,
  context: Record<string, unknown>,
): boolean {
  if (!definition.match || Object.keys(definition.match).length === 0) return true;
  for (const [key, expected] of Object.entries(definition.match)) {
    if (String(context[key] ?? '') !== String(expected ?? '')) return false;
  }
  return true;
}

export function resolveCommissionBasisAmount(
  basis: CommissionBasis,
  premiums: PremiumInputs,
): string {
  switch (basis) {
    case 'GROSS_PREMIUM':
      return premiums.grossPremium;
    case 'NET_PREMIUM':
      return premiums.netPremium ?? premiums.grossPremium;
    case 'PREMIUM_AFTER_DISCOUNT':
      return premiums.premiumAfterDiscount ?? premiums.grossPremium;
    case 'PREMIUM_AFTER_TAX':
      return premiums.premiumAfterTax ?? premiums.grossPremium;
    case 'FIXED_AMOUNT':
      return premiums.grossPremium;
    default:
      return premiums.grossPremium;
  }
}

export function selectTier(args: {
  basisAmount: string;
  tiers: NonNullable<CommissionRuleDefinition['tiers']>;
  currencyCode?: string;
}): NonNullable<CommissionRuleDefinition['tiers']>[number] | null {
  const currencyCode = args.currencyCode ?? 'USD';
  const scale = currencyScale(currencyCode);
  const amount = moneyFromDecimal(args.basisAmount, currencyCode, scale);
  const sorted = [...args.tiers].sort((a, b) =>
    moneyCmp(
      moneyFromDecimal(a.minAmount, currencyCode, scale),
      moneyFromDecimal(b.minAmount, currencyCode, scale),
    ),
  );
  for (const tier of sorted) {
    const min = moneyFromDecimal(tier.minAmount, currencyCode, scale);
    const max =
      tier.maxAmount != null && tier.maxAmount !== ''
        ? moneyFromDecimal(tier.maxAmount, currencyCode, scale)
        : null;
    if (moneyCmp(amount, min) >= 0 && (max == null || moneyCmp(amount, max) <= 0)) return tier;
  }
  const open = [...sorted].reverse().find((t) => t.maxAmount == null || t.maxAmount === '');
  return open ?? null;
}

export function assertSplitTotals(splits: Array<{ shareRate: string }>, tolerance = '0.000001'): void {
  if (!splits.length) return;
  const toMicro = (rate: string): bigint => {
    const normalized = normalizeShareRate(rate.trim());
    const [w = '0', f = ''] = normalized.split('.');
    return BigInt(w || '0') * 100_000_000n + BigInt((f + '00000000').slice(0, 8));
  };
  const total = splits.reduce((s, x) => s + toMicro(x.shareRate), 0n);
  const one = 100_000_000n;
  const hundred = 100n * one;
  const [tw = '0', tf = ''] = tolerance.split('.');
  const tol = BigInt(tw || '0') * 100_000_000n + BigInt((tf + '00000000').slice(0, 8));
  const near = (target: bigint) => {
    const d = total > target ? total - target : target - total;
    return d <= tol;
  };
  if (!near(one) && !near(hundred)) {
    throw new Error('COMMISSION_SPLIT_INVALID');
  }
}

function normalizeShareRate(rate: string): string {
  const trimmed = rate.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return trimmed;
  const [w = '0', f = ''] = trimmed.split('.');
  const micro = BigInt(w) * 100_000_000n + BigInt((f + '00000000').slice(0, 8));
  // Values > 1 are treated as percentages (e.g. 50 → 0.50)
  if (micro > 100_000_000n) {
    const asFraction = micro / 100n;
    const whole = asFraction / 100_000_000n;
    const rem = asFraction % 100_000_000n;
    return `${whole.toString()}.${rem.toString().padStart(8, '0')}`;
  }
  return trimmed;
}

export function buildCommissionIdempotencyKey(parts: {
  transactionType: string;
  policyId: string;
  policyVersionId?: string | null;
  producerId: string;
  ruleVersionId?: string | null;
  sourceEvent: string;
}): string {
  return [
    parts.transactionType,
    parts.policyId,
    parts.policyVersionId ?? 'NONE',
    parts.producerId,
    parts.ruleVersionId ?? 'NONE',
    parts.sourceEvent,
  ].join(':');
}

export function calculateCommission(args: {
  definition: CommissionRuleDefinition;
  premiums: PremiumInputs;
  producers: ProducerSplitInput[];
  /** Optional hierarchy overrides: producerId + role + rate */
  overrides?: Array<{ producerId: string; role: string; rate: string }>;
  ruleCode?: string;
  ruleVersion?: number;
}): CommissionCalculationResult {
  const currencyCode = args.premiums.currencyCode;
  const scale = scaleForCurrency(currencyCode);
  const basis = args.definition.basis;
  const basisAmount = resolveCommissionBasisAmount(basis, args.premiums);
  const basisMoney = moneyFromDecimal(basisAmount, currencyCode, scale);

  let rate: string | null = args.definition.rate ?? null;
  let commissionMoney =
    basis === 'FIXED_AMOUNT' && args.definition.fixedAmount
      ? moneyFromDecimal(args.definition.fixedAmount, currencyCode, scale)
      : moneyZero(currencyCode, scale);

  let tierUsed: unknown = null;
  if (basis !== 'FIXED_AMOUNT') {
    if (args.definition.tiers?.length) {
      const tier = selectTier({
        basisAmount,
        tiers: args.definition.tiers,
        currencyCode,
      });
      if (!tier) throw new Error('COMMISSION_TIER_NOT_FOUND');
      tierUsed = tier;
      if (tier.fixedAmount) {
        commissionMoney = moneyFromDecimal(tier.fixedAmount, currencyCode, scale);
        rate = null;
      } else if (tier.rate) {
        rate = tier.rate;
        commissionMoney = moneyMulRate(basisMoney, tier.rate);
      } else {
        throw new Error('COMMISSION_TIER_INVALID');
      }
    } else if (rate) {
      commissionMoney = moneyMulRate(basisMoney, rate);
    } else if (args.definition.fixedAmount) {
      commissionMoney = moneyFromDecimal(args.definition.fixedAmount, currencyCode, scale);
    } else {
      throw new Error('COMMISSION_RATE_MISSING');
    }
  }

  if (args.definition.maxTotalRate && rate) {
    const rateMicro = (() => {
      const n = normalizeShareRate(rate);
      const [w = '0', f = ''] = n.split('.');
      return BigInt(w || '0') * 100_000_000n + BigInt((f + '00000000').slice(0, 8));
    })();
    const maxMicro = (() => {
      const n = normalizeShareRate(args.definition.maxTotalRate);
      const [w = '0', f = ''] = n.split('.');
      return BigInt(w || '0') * 100_000_000n + BigInt((f + '00000000').slice(0, 8));
    })();
    if (rateMicro > maxMicro) {
      throw new Error('COMMISSION_RATE_EXCEEDS_MAX');
    }
  }

  const producers =
    args.producers.length > 0
      ? args.producers
      : [{ producerId: 'UNKNOWN', shareRate: '1', producerRole: 'PRIMARY' }];

  assertSplitTotals(producers.map((p) => ({ shareRate: normalizeShareRate(p.shareRate) })));

  const components: CommissionComponentResult[] = [];
  let seq = 1;
  let allocated = moneyZero(currencyCode, scale);

  for (let i = 0; i < producers.length; i++) {
    const p = producers[i]!;
    const share = normalizeShareRate(p.shareRate);
    const isLast = i === producers.length - 1;
    let shareAmt = moneyMulRate(commissionMoney, share);
    if (isLast) {
      // Allocate remainder to last producer to avoid rounding drift
      shareAmt = moneySub(commissionMoney, allocated);
    } else {
      allocated = moneyAdd(allocated, shareAmt);
    }
    components.push({
      producerId: p.producerId,
      producerRole: p.producerRole ?? 'PRIMARY',
      componentType: 'SHARE',
      shareRate: share,
      amount: moneyToDecimalString(shareAmt),
      sequence: seq++,
    });
  }

  // Override foundation — additional amounts based on primary commission
  for (const ov of args.overrides ?? []) {
    const ovAmt = moneyMulRate(commissionMoney, normalizeShareRate(ov.rate));
    components.push({
      producerId: ov.producerId,
      producerRole: ov.role,
      componentType: 'OVERRIDE',
      shareRate: normalizeShareRate(ov.rate),
      amount: moneyToDecimalString(ovAmt),
      sequence: seq++,
    });
  }

  const commissionAmount = moneyToDecimalString(commissionMoney);
  return {
    basis,
    basisAmount: moneyToDecimalString(basisMoney),
    rate,
    commissionAmount,
    currencyCode,
    components,
    trace: {
      ruleCode: args.ruleCode,
      ruleVersion: args.ruleVersion,
      basis,
      basisAmount: moneyToDecimalString(basisMoney),
      rate,
      tier: tierUsed,
      commissionAmount,
      splits: components.filter((c) => c.componentType === 'SHARE'),
      overrides: components.filter((c) => c.componentType === 'OVERRIDE'),
    },
  };
}

/** Endorsement: commission on premium adjustment only. */
export function calculateAdjustmentCommission(args: {
  definition: CommissionRuleDefinition;
  currencyCode: string;
  premiumAdjustment: string;
  producers: ProducerSplitInput[];
  ruleCode?: string;
  ruleVersion?: number;
}): CommissionCalculationResult {
  return calculateCommission({
    definition: args.definition,
    premiums: {
      currencyCode: args.currencyCode,
      grossPremium: args.premiumAdjustment,
      netPremium: args.premiumAdjustment,
    },
    producers: args.producers,
    ruleCode: args.ruleCode,
    ruleVersion: args.ruleVersion,
  });
}

/** Cancellation clawback: reverse original commission amount (sign handled by caller). */
export function buildReversalAmount(originalCommissionAmount: string, currencyCode: string): string {
  const scale = scaleForCurrency(currencyCode);
  const money = moneyFromDecimal(originalCommissionAmount, currencyCode, scale);
  const negated = { ...money, minor: -money.minor };
  return moneyToDecimalString(negated);
}
