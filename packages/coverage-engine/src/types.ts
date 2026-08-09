import {
  moneyFromDecimal,
  moneySub,
  moneyToDecimalString,
} from '@insuranex/rating-engine';
import { evaluateRules, type BusinessRuleDefinition, type RuleExecutionResult } from '@insuranex/rule-engine';

export type CoverageResultCode = 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'REFER';

export type PolicyCoverageInput = {
  policyStatus: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  lossDate: Date;
  currencyCode: string;
  productCode?: string;
  lobCode?: string;
};

export type CoverCoverageInput = {
  coverCode: string;
  selected: boolean;
  mandatory?: boolean;
  limitAmount?: string | null;
  deductibleAmount?: string | null;
  sumInsured?: string | null;
  claimedAmount: string;
};

export type CoverageVerificationInput = {
  policy: PolicyCoverageInput;
  covers: CoverCoverageInput[];
  riskPresent: boolean;
  lossType?: string | null;
  rules?: BusinessRuleDefinition[];
  ruleContext?: Record<string, unknown>;
};

export type CoverCoverageOutcome = {
  coverCode: string;
  result: CoverageResultCode;
  claimedAmount: string;
  limitAmount: string | null;
  deductibleAmount: string | null;
  eligibleAmount: string | null;
  reasons: string[];
};

export type CoverageVerificationResult = {
  overall: CoverageResultCode;
  policyEligible: boolean;
  policyIssues: string[];
  covers: CoverCoverageOutcome[];
  rules?: RuleExecutionResult;
  trace: Record<string, unknown>;
};

export function scaleForCurrency(currencyCode: string): number {
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function verifyPolicyEligibility(policy: PolicyCoverageInput): {
  eligible: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  if (!['ISSUED', 'ACTIVE'].includes(policy.policyStatus)) {
    issues.push('POLICY_STATUS_NOT_CLAIMABLE');
  }
  if (policy.lossDate < policy.effectiveFrom) {
    issues.push('LOSS_BEFORE_INCEPTION');
  }
  if (policy.effectiveTo && policy.lossDate > policy.effectiveTo) {
    issues.push('LOSS_AFTER_EXPIRY');
  }
  return { eligible: issues.length === 0, issues };
}

export function resolveEligibleAmount(args: {
  currencyCode: string;
  claimedAmount: string;
  limitAmount?: string | null;
  deductibleAmount?: string | null;
  sumInsured?: string | null;
}): { eligibleAmount: string; appliedLimit: string | null; deductible: string | null; trace: Record<string, unknown> } {
  const scale = scaleForCurrency(args.currencyCode);
  let working = moneyFromDecimal(args.claimedAmount, args.currencyCode, scale);

  let appliedLimit: string | null = null;
  const caps = [args.limitAmount, args.sumInsured].filter(Boolean) as string[];
  for (const cap of caps) {
    const lim = moneyFromDecimal(cap, args.currencyCode, scale);
    if (working.minor > lim.minor) {
      working = lim;
      appliedLimit = moneyToDecimalString(lim);
    }
  }

  let deductible: string | null = null;
  if (args.deductibleAmount) {
    const ded = moneyFromDecimal(args.deductibleAmount, args.currencyCode, scale);
    deductible = moneyToDecimalString(ded);
    working = working.minor > ded.minor ? moneySub(working, ded) : moneyFromDecimal('0', args.currencyCode, scale);
  }

  return {
    eligibleAmount: moneyToDecimalString(working),
    appliedLimit,
    deductible,
    trace: {
      claimedAmount: args.claimedAmount,
      limitAmount: args.limitAmount ?? null,
      sumInsured: args.sumInsured ?? null,
      deductibleAmount: args.deductibleAmount ?? null,
      eligibleAmount: moneyToDecimalString(working),
    },
  };
}

export function verifyCoverage(input: CoverageVerificationInput): CoverageVerificationResult {
  const policyCheck = verifyPolicyEligibility(input.policy);
  const coverOutcomes: CoverCoverageOutcome[] = [];

  if (!input.riskPresent) {
    return {
      overall: 'NOT_ELIGIBLE',
      policyEligible: policyCheck.eligible,
      policyIssues: [...policyCheck.issues, 'RISK_REQUIRED'],
      covers: [],
      trace: { policy: input.policy, reason: 'RISK_REQUIRED' },
    };
  }

  for (const cover of input.covers) {
    const reasons: string[] = [];
    if (!cover.selected) {
      reasons.push('COVER_NOT_SELECTED');
      coverOutcomes.push({
        coverCode: cover.coverCode,
        result: 'NOT_ELIGIBLE',
        claimedAmount: cover.claimedAmount,
        limitAmount: cover.limitAmount ?? null,
        deductibleAmount: cover.deductibleAmount ?? null,
        eligibleAmount: null,
        reasons,
      });
      continue;
    }

    const amounts = resolveEligibleAmount({
      currencyCode: input.policy.currencyCode,
      claimedAmount: cover.claimedAmount,
      limitAmount: cover.limitAmount,
      deductibleAmount: cover.deductibleAmount,
      sumInsured: cover.sumInsured,
    });

    coverOutcomes.push({
      coverCode: cover.coverCode,
      result: policyCheck.eligible ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
      claimedAmount: cover.claimedAmount,
      limitAmount: cover.limitAmount ?? null,
      deductibleAmount: cover.deductibleAmount ?? null,
      eligibleAmount: amounts.eligibleAmount,
      reasons: policyCheck.eligible ? [] : [...policyCheck.issues],
    });
  }

  let rules: RuleExecutionResult | undefined;
  if (input.rules?.length) {
    rules = evaluateRules(input.rules, {
      ...(input.ruleContext ?? {}),
      lossType: input.lossType,
      policyStatus: input.policy.policyStatus,
      productCode: input.policy.productCode,
      lobCode: input.policy.lobCode,
      coverCodes: input.covers.map((c) => c.coverCode),
    });
  }

  let overall: CoverageResultCode = 'NOT_ELIGIBLE';
  if (!policyCheck.eligible) {
    overall = 'NOT_ELIGIBLE';
  } else if (rules?.outcome === 'REFER' || rules?.outcome === 'REQUIRE_APPROVAL') {
    overall = 'REFER';
  } else if (rules?.outcome === 'REJECT') {
    overall = 'NOT_ELIGIBLE';
  } else if (coverOutcomes.some((c) => c.result === 'ELIGIBLE')) {
    overall = 'ELIGIBLE';
  }

  return {
    overall,
    policyEligible: policyCheck.eligible,
    policyIssues: policyCheck.issues,
    covers: coverOutcomes,
    rules,
    trace: {
      lossDate: input.policy.lossDate.toISOString(),
      policyStatus: input.policy.policyStatus,
      policyIssues: policyCheck.issues,
      covers: coverOutcomes,
      rulesOutcome: rules?.outcome ?? null,
    },
  };
}
