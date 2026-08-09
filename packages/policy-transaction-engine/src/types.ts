import { calculatePremium, currencyScale, moneyFromDecimal, moneySub, moneyToDecimalString, type PricingConfig, type PricingResult } from '@insuranex/rating-engine';
import { evaluateRules, type BusinessRuleDefinition, type RuleExecutionResult } from '@insuranex/rule-engine';

export type PolicyTransactionKind = 'ENDORSEMENT' | 'CANCELLATION' | 'REINSTATEMENT' | 'CORRECTION';

export type PolicyTransactionStatus =
  | 'DRAFT'
  | 'VALIDATED'
  | 'SUBMITTED'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXECUTED'
  | 'CANCELLED';

export type PolicyChangeOp = 'ADD' | 'REMOVE' | 'REPLACE' | 'UPDATE';

export const POLICY_TRANSACTION_STATUS_TRANSITIONS: Record<
  PolicyTransactionStatus,
  PolicyTransactionStatus[]
> = {
  DRAFT: ['VALIDATED', 'CANCELLED'],
  VALIDATED: ['SUBMITTED', 'APPROVAL_PENDING', 'APPROVED', 'EXECUTED', 'DRAFT', 'CANCELLED'],
  SUBMITTED: ['APPROVAL_PENDING', 'APPROVED', 'EXECUTED', 'CANCELLED'],
  APPROVAL_PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['EXECUTED', 'CANCELLED'],
  REJECTED: ['DRAFT', 'CANCELLED'],
  EXECUTED: [],
  CANCELLED: [],
};

export function canTransitionTransactionStatus(
  from: PolicyTransactionStatus,
  to: PolicyTransactionStatus,
): boolean {
  return (POLICY_TRANSACTION_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

export function assertTransactionStatusTransition(
  from: PolicyTransactionStatus,
  to: PolicyTransactionStatus,
): void {
  if (!canTransitionTransactionStatus(from, to)) {
    throw new Error(`Invalid policy transaction status transition ${from} → ${to}`);
  }
}

export type PolicyChangeItem = {
  fieldKey: string;
  op: PolicyChangeOp;
  oldValue?: unknown;
  newValue?: unknown;
  section?: string;
};

export type BeforeAfterRow = {
  fieldKey: string;
  op: PolicyChangeOp;
  oldValue: unknown;
  newValue: unknown;
  section: string;
};

export function buildBeforeAfter(changes: PolicyChangeItem[]): BeforeAfterRow[] {
  return changes.map((c) => ({
    fieldKey: c.fieldKey,
    op: c.op,
    oldValue: c.oldValue ?? null,
    newValue: c.op === 'REMOVE' ? null : (c.newValue ?? null),
    section: c.section ?? 'main',
  }));
}

export function buildExecutionKey(policyId: string, transactionId: string): string {
  return `${policyId}:${transactionId}`;
}

export type EffectiveDateValidationInput = {
  effectiveDate: Date;
  policyEffectiveFrom: Date;
  policyEffectiveTo: Date | null;
  allowBackdating: boolean;
  asOf?: Date;
};

export type EffectiveDateIssue = { code: string; messageKey: string };

export function validateEffectiveDate(input: EffectiveDateValidationInput): EffectiveDateIssue[] {
  const issues: EffectiveDateIssue[] = [];
  const asOf = input.asOf ?? new Date();
  const eff = input.effectiveDate;

  if (Number.isNaN(eff.getTime())) {
    issues.push({ code: 'EFFECTIVE_DATE_INVALID', messageKey: 'txn.eligibility.effective_date_invalid' });
    return issues;
  }

  if (eff < input.policyEffectiveFrom) {
    issues.push({
      code: 'EFFECTIVE_BEFORE_POLICY',
      messageKey: 'txn.eligibility.effective_before_policy',
    });
  }

  if (input.policyEffectiveTo && eff > input.policyEffectiveTo) {
    issues.push({
      code: 'EFFECTIVE_AFTER_POLICY',
      messageKey: 'txn.eligibility.effective_after_policy',
    });
  }

  if (!input.allowBackdating) {
    const startOfToday = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
    if (eff < startOfToday) {
      issues.push({
        code: 'BACKDATING_NOT_ALLOWED',
        messageKey: 'txn.eligibility.backdating_not_allowed',
      });
    }
  }

  return issues;
}

export type ApplyChangesInput = {
  fieldValues: Record<string, unknown>;
  selectedCoverCodes: string[];
  changes: PolicyChangeItem[];
};

export type ApplyChangesResult = {
  fieldValues: Record<string, unknown>;
  selectedCoverCodes: string[];
};

/** Apply change-set in memory — never mutates the issued policy. */
export function applyChangesInMemory(input: ApplyChangesInput): ApplyChangesResult {
  const fieldValues = { ...input.fieldValues };
  const covers = new Set(input.selectedCoverCodes);

  for (const change of input.changes) {
    if (change.fieldKey.startsWith('cover.')) {
      const coverCode = change.fieldKey.slice('cover.'.length);
      if (change.op === 'ADD' || (change.op === 'UPDATE' && change.newValue === true)) {
        covers.add(coverCode);
      } else if (change.op === 'REMOVE' || (change.op === 'UPDATE' && change.newValue === false)) {
        covers.delete(coverCode);
      } else if (change.op === 'REPLACE' && typeof change.newValue === 'boolean') {
        if (change.newValue) covers.add(coverCode);
        else covers.delete(coverCode);
      }
      continue;
    }

    if (change.op === 'REMOVE') {
      delete fieldValues[change.fieldKey];
    } else {
      fieldValues[change.fieldKey] = change.newValue;
    }
  }

  return { fieldValues, selectedCoverCodes: [...covers] };
}

export function resolveSumInsuredFromFields(
  fieldValues: Record<string, unknown>,
  fieldCode = 'risk.sumInsured',
): string {
  const candidates = [fieldCode, 'vehicle.vehicleValue', 'drone.value', 'property.buildingValue'];
  for (const key of candidates) {
    const raw = fieldValues[key];
    if (raw !== undefined && raw !== null && raw !== '') return String(raw);
  }
  return '0';
}

export type RecalculatePremiumInput = {
  currencyCode: string;
  fieldValues: Record<string, unknown>;
  selectedCoverCodes: string[];
  pricingConfig: PricingConfig;
  rules: BusinessRuleDefinition[];
  previousTotalPayable: string;
  productCode?: string;
  lobCode?: string;
};

export type RecalculatePremiumResult = {
  pricing: PricingResult;
  rules: RuleExecutionResult;
  previousTotalPayable: string;
  newTotalPayable: string;
  premiumAdjustment: string;
};

export function recalculatePremiumImpact(input: RecalculatePremiumInput): RecalculatePremiumResult {
  const sumInsured = resolveSumInsuredFromFields(input.fieldValues);
  const ruleContext: Record<string, unknown> = {
    ...input.fieldValues,
    currencyCode: input.currencyCode,
    productCode: input.productCode,
    lobCode: input.lobCode,
    sumInsured: Number(sumInsured),
  };

  if (input.fieldValues['vehicle.manufactureYear'] != null) {
    const year = Number(input.fieldValues['vehicle.manufactureYear']);
    if (!Number.isNaN(year)) {
      ruleContext['vehicle.age'] = new Date().getFullYear() - year;
    }
  }

  const rules = evaluateRules(input.rules, ruleContext);
  const pricing = calculatePremium({
    currencyCode: input.currencyCode,
    sumInsured,
    selectedCoverCodes: input.selectedCoverCodes,
    pricingConfig: input.pricingConfig,
    tariffCode: rules.tariffCode,
  });

  const previous = moneyFromDecimal(
    input.previousTotalPayable || '0',
    input.currencyCode,
    currencyScale(input.currencyCode),
  );
  const next = moneyFromDecimal(
    pricing.totalPayable || '0',
    input.currencyCode,
    currencyScale(input.currencyCode),
  );
  const adjustment = moneyToDecimalString(moneySub(next, previous));

  return {
    pricing,
    rules,
    previousTotalPayable: String(input.previousTotalPayable),
    newTotalPayable: pricing.totalPayable,
    premiumAdjustment: adjustment,
  };
}

export type ConcurrencyCheckInput = {
  basePolicyVersionNumber: number;
  currentPolicyVersionNumber: number;
};

export function assertOptimisticConcurrency(input: ConcurrencyCheckInput): void {
  if (input.basePolicyVersionNumber !== input.currentPolicyVersionNumber) {
    const err = new Error('POLICY_VERSION_CHANGED');
    (err as Error & { code: string }).code = 'POLICY_VERSION_CHANGED';
    throw err;
  }
}

export type TransactionTypeConfig = {
  code: string;
  nameKey: string;
  transactionKind: PolicyTransactionKind;
  requiresApproval: boolean;
  recalculationRequired: boolean;
  documentGenerationRequired: boolean;
  allowBackdating: boolean;
  allowedFields: string[];
};

/** AI advisory extension — never executes transactions. */
export type PolicyTransactionAiExtensionPoint = {
  explainChanges?: (payload: Record<string, unknown>) => Promise<string>;
  recommendEndorsement?: (payload: Record<string, unknown>) => Promise<string>;
};

export const policyTransactionAiExtensionPoint: PolicyTransactionAiExtensionPoint = {};
