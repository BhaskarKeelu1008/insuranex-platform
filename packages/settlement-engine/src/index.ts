import {
  moneyFromDecimal,
  moneyMulRate,
  moneySub,
  moneyToDecimalString,
  moneyZero,
  type Money,
} from '@insuranex/rating-engine';
import { evaluateRules, type BusinessRuleDefinition, type RuleExecutionResult } from '@insuranex/rule-engine';

export type SettlementStatus =
  | 'DRAFT'
  | 'CALCULATED'
  | 'REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'CANCELLED';

export const SETTLEMENT_STATUS_TRANSITIONS: Record<SettlementStatus, SettlementStatus[]> = {
  DRAFT: ['CALCULATED', 'CANCELLED'],
  CALCULATED: ['REVIEW', 'APPROVAL_PENDING', 'APPROVED', 'CANCELLED'],
  REVIEW: ['APPROVAL_PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVAL_PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PARTIALLY_PAID', 'PAID', 'CANCELLED'],
  REJECTED: ['CANCELLED'],
  PARTIALLY_PAID: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
};

export function canTransitionSettlementStatus(from: SettlementStatus, to: SettlementStatus): boolean {
  return (SETTLEMENT_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function assertSettlementStatusTransition(from: SettlementStatus, to: SettlementStatus): void {
  if (!canTransitionSettlementStatus(from, to)) {
    throw new Error(`Invalid settlement status transition ${from} → ${to}`);
  }
}

export type DeductibleType = 'FIXED' | 'PERCENTAGE' | 'PER_OCCURRENCE';

/** Configurable settlement pipeline — order is fixed and documented. */
export type SettlementPipelineConfig = {
  applyAssessment: boolean;
  applyCoverLimit: boolean;
  applySublimit: boolean;
  applySumInsured: boolean;
  applyDepreciation: boolean;
  applyDeductible: boolean;
  applyExcess: boolean;
  applyRecoveries: boolean;
  applySalvage: boolean;
  deductibleType: DeductibleType;
  /** Percentage as decimal string, e.g. "0.10" for 10%. */
  deductiblePercent?: string | null;
  depreciationPercent?: string | null;
};

export const DEFAULT_SETTLEMENT_PIPELINE: SettlementPipelineConfig = {
  applyAssessment: true,
  applyCoverLimit: true,
  applySublimit: true,
  applySumInsured: true,
  applyDepreciation: false,
  applyDeductible: true,
  applyExcess: true,
  applyRecoveries: true,
  applySalvage: true,
  deductibleType: 'FIXED',
};

export type SettlementCalculationInput = {
  currencyCode: string;
  claimedAmount: string;
  assessedAmount?: string | null;
  coverLimit?: string | null;
  sublimit?: string | null;
  sumInsured?: string | null;
  deductibleFixed?: string | null;
  excessAmount?: string | null;
  recoveryAmount?: string | null;
  salvageAmount?: string | null;
  config?: Partial<SettlementPipelineConfig>;
  rules?: BusinessRuleDefinition[];
  ruleContext?: Record<string, unknown>;
};

export type SettlementStep = {
  code: string;
  label: string;
  inputAmount: string;
  outputAmount: string;
  delta: string;
  applied: boolean;
  detail?: Record<string, unknown>;
};

export type SettlementCalculationResult = {
  claimedAmount: string;
  assessedAmount: string;
  approvedAmount: string;
  steps: SettlementStep[];
  trace: Record<string, unknown>;
  components: Array<{
    componentCode: string;
    sequence: number;
    inputAmount: string;
    outputAmount: string;
    applied: boolean;
    detail: Record<string, unknown>;
  }>;
  requiresApproval: boolean;
  rules?: RuleExecutionResult;
  config: SettlementPipelineConfig;
};

export function scaleForCurrency(currencyCode: string): number {
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

function moneyPct(base: Money, percentDecimal: string): Money {
  return moneyMulRate(base, percentDecimal, 'HALF_UP');
}

/**
 * Deterministic settlement pipeline (fixed order):
 * 1. Assessment basis (assessed or claimed)
 * 2. Cover limit
 * 3. Sublimit
 * 4. Sum insured cap
 * 5. Depreciation
 * 6. Deductible
 * 7. Excess
 * 8. Recoveries
 * 9. Salvage
 * → Approved settlement
 */
export function calculateSettlement(input: SettlementCalculationInput): SettlementCalculationResult {
  const config: SettlementPipelineConfig = { ...DEFAULT_SETTLEMENT_PIPELINE, ...(input.config ?? {}) };
  const scale = scaleForCurrency(input.currencyCode);
  const cc = input.currencyCode;
  const steps: SettlementStep[] = [];
  const components: SettlementCalculationResult['components'] = [];
  let seq = 1;

  const claimed = moneyFromDecimal(input.claimedAmount, cc, scale);
  let working =
    config.applyAssessment && input.assessedAmount != null && input.assessedAmount !== ''
      ? moneyFromDecimal(input.assessedAmount, cc, scale)
      : claimed;

  const assessedAmount = moneyToDecimalString(working);
  steps.push({
    code: 'ASSESSMENT',
    label: 'Assessment basis',
    inputAmount: moneyToDecimalString(claimed),
    outputAmount: assessedAmount,
    delta: moneyToDecimalString(moneySub(working, claimed)),
    applied: config.applyAssessment,
  });
  components.push({
    componentCode: 'ASSESSMENT',
    sequence: seq++,
    inputAmount: moneyToDecimalString(claimed),
    outputAmount: assessedAmount,
    applied: config.applyAssessment,
    detail: { usedAssessed: config.applyAssessment && Boolean(input.assessedAmount) },
  });

  const applyCap = (code: string, label: string, enabled: boolean, cap?: string | null) => {
    const before = working;
    let applied = false;
    if (enabled && cap) {
      const lim = moneyFromDecimal(cap, cc, scale);
      if (working.minor > lim.minor) {
        working = lim;
        applied = true;
      }
    }
    steps.push({
      code,
      label,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      delta: moneyToDecimalString(moneySub(working, before)),
      applied,
      detail: { cap: cap ?? null },
    });
    components.push({
      componentCode: code,
      sequence: seq++,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      applied,
      detail: { cap: cap ?? null },
    });
  };

  applyCap('COVER_LIMIT', 'Cover limit', config.applyCoverLimit, input.coverLimit);
  applyCap('SUBLIMIT', 'Sublimit', config.applySublimit, input.sublimit);
  applyCap('SUM_INSURED', 'Sum insured', config.applySumInsured, input.sumInsured);

  // Depreciation foundation
  {
    const before = working;
    let applied = false;
    let depAmt = moneyZero(cc, scale);
    if (config.applyDepreciation && config.depreciationPercent) {
      depAmt = moneyPct(working, config.depreciationPercent);
      working = working.minor > depAmt.minor ? moneySub(working, depAmt) : moneyZero(cc, scale);
      applied = depAmt.minor > 0n;
    }
    steps.push({
      code: 'DEPRECIATION',
      label: 'Depreciation',
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      delta: moneyToDecimalString(moneySub(working, before)),
      applied,
      detail: { percent: config.depreciationPercent ?? null, amount: moneyToDecimalString(depAmt) },
    });
    components.push({
      componentCode: 'DEPRECIATION',
      sequence: seq++,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      applied,
      detail: { percent: config.depreciationPercent ?? null },
    });
  }

  // Deductible
  {
    const before = working;
    let ded = moneyZero(cc, scale);
    let applied = false;
    if (config.applyDeductible) {
      if (config.deductibleType === 'PERCENTAGE' && config.deductiblePercent) {
        ded = moneyPct(before, config.deductiblePercent);
      } else if (input.deductibleFixed) {
        ded = moneyFromDecimal(input.deductibleFixed, cc, scale);
      }
      if (ded.minor > 0n) {
        working = working.minor > ded.minor ? moneySub(working, ded) : moneyZero(cc, scale);
        applied = true;
      }
    }
    steps.push({
      code: 'DEDUCTIBLE',
      label: 'Deductible',
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      delta: moneyToDecimalString(moneySub(working, before)),
      applied,
      detail: {
        type: config.deductibleType,
        amount: moneyToDecimalString(ded),
        percent: config.deductiblePercent ?? null,
      },
    });
    components.push({
      componentCode: 'DEDUCTIBLE',
      sequence: seq++,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      applied,
      detail: { type: config.deductibleType, amount: moneyToDecimalString(ded) },
    });
  }

  // Excess (separate from deductible)
  {
    const before = working;
    let applied = false;
    if (config.applyExcess && input.excessAmount) {
      const excess = moneyFromDecimal(input.excessAmount, cc, scale);
      if (excess.minor > 0n) {
        working = working.minor > excess.minor ? moneySub(working, excess) : moneyZero(cc, scale);
        applied = true;
      }
    }
    steps.push({
      code: 'EXCESS',
      label: 'Excess',
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      delta: moneyToDecimalString(moneySub(working, before)),
      applied,
      detail: { excess: input.excessAmount ?? null },
    });
    components.push({
      componentCode: 'EXCESS',
      sequence: seq++,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      applied,
      detail: { excess: input.excessAmount ?? null },
    });
  }

  const subtract = (code: string, label: string, enabled: boolean, amount?: string | null) => {
    const before = working;
    let applied = false;
    if (enabled && amount) {
      const m = moneyFromDecimal(amount, cc, scale);
      if (m.minor > 0n) {
        working = working.minor > m.minor ? moneySub(working, m) : moneyZero(cc, scale);
        applied = true;
      }
    }
    steps.push({
      code,
      label,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      delta: moneyToDecimalString(moneySub(working, before)),
      applied,
      detail: { amount: amount ?? null },
    });
    components.push({
      componentCode: code,
      sequence: seq++,
      inputAmount: moneyToDecimalString(before),
      outputAmount: moneyToDecimalString(working),
      applied,
      detail: { amount: amount ?? null },
    });
  };

  subtract('RECOVERY', 'Recoveries', config.applyRecoveries, input.recoveryAmount);
  subtract('SALVAGE', 'Salvage', config.applySalvage, input.salvageAmount);

  const approvedAmount = moneyToDecimalString(working);

  let rules: RuleExecutionResult | undefined;
  let requiresApproval = false;
  if (input.rules?.length) {
    rules = evaluateRules(input.rules, {
      ...(input.ruleContext ?? {}),
      settlementAmount: approvedAmount,
      claimedAmount: moneyToDecimalString(claimed),
      assessedAmount,
    });
    if (rules.outcome === 'REQUIRE_APPROVAL' || rules.outcome === 'REFER') {
      requiresApproval = true;
    }
  }

  return {
    claimedAmount: moneyToDecimalString(claimed),
    assessedAmount,
    approvedAmount,
    steps,
    components,
    requiresApproval,
    rules,
    config,
    trace: {
      currencyCode: cc,
      pipelineOrder: [
        'ASSESSMENT',
        'COVER_LIMIT',
        'SUBLIMIT',
        'SUM_INSURED',
        'DEPRECIATION',
        'DEDUCTIBLE',
        'EXCESS',
        'RECOVERY',
        'SALVAGE',
      ],
      steps,
      approvedAmount,
      requiresApproval,
      rulesOutcome: rules?.outcome ?? null,
    },
  };
}

/** Reinsurance claim share foundation — no settlement posting. */
export function allocateSettlementReinsurance(args: {
  currencyCode: string;
  grossSettlement: string;
  retentionRate?: string | null;
  cededRate?: string | null;
}): {
  gross: string;
  retention: string;
  ceded: string;
  trace: Record<string, unknown>;
} {
  const scale = scaleForCurrency(args.currencyCode);
  const gross = moneyFromDecimal(args.grossSettlement, args.currencyCode, scale);
  const cededRate = args.cededRate ?? '0';
  const retentionRate = args.retentionRate ?? (args.cededRate ? null : '1');

  let ceded = moneyMulRate(gross, cededRate, 'HALF_UP');
  let retention: Money;
  if (retentionRate != null) {
    retention = moneyMulRate(gross, retentionRate, 'HALF_UP');
    if (args.cededRate == null) {
      ceded = moneySub(gross, retention);
    } else if (retention.minor + ceded.minor !== gross.minor) {
      // Prefer explicit rates; residual on retention when both provided
      retention = moneySub(gross, ceded);
    }
  } else {
    retention = moneySub(gross, ceded);
  }

  return {
    gross: moneyToDecimalString(gross),
    retention: moneyToDecimalString(retention),
    ceded: moneyToDecimalString(ceded),
    trace: {
      grossSettlement: moneyToDecimalString(gross),
      retentionRate: retentionRate ?? null,
      cededRate,
      retentionShare: moneyToDecimalString(retention),
      cededShare: moneyToDecimalString(ceded),
    },
  };
}

export function evaluateClaimClosureEligibility(args: {
  settlementStatuses: SettlementStatus[];
  pendingPaymentStatuses: string[];
  outstandingMinorTotal: bigint;
}): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const openSettlements = args.settlementStatuses.filter(
    (s) => !['PAID', 'CANCELLED', 'REJECTED'].includes(s),
  );
  if (openSettlements.length) {
    reasons.push('OPEN_SETTLEMENT');
  }
  if (args.pendingPaymentStatuses.length) {
    reasons.push('PENDING_PAYMENT');
  }
  if (args.outstandingMinorTotal > 0n) {
    reasons.push('OUTSTANDING_AMOUNT');
  }
  return { eligible: reasons.length === 0, reasons };
}

/** AI advisory only — never authoritative for settlement/payment. */
export type SettlementAiExtensionPoint = {
  summarizeSettlement?: unknown;
  explainCalculation?: unknown;
  anomalyAdvisory?: unknown;
};

export const settlementAiExtensionPoint: SettlementAiExtensionPoint = {};

/** Finance Phase 12 hooks — event type constants only. */
export const FINANCE_EVENT_TYPES = [
  'SETTLEMENT_APPROVED',
  'PAYMENT_REQUESTED',
  'PAYMENT_SUCCESS',
  'PAYMENT_FAILED',
  'RECOVERY_RECORDED',
] as const;

export type FinanceEventType = (typeof FINANCE_EVENT_TYPES)[number];
