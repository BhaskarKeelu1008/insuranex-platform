import { formatPolicyNumber, type PolicyNumberConfig } from '@insuranex/policy-engine';
import {
  moneyAdd,
  moneyFromDecimal,
  moneyMulRate,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type JournalStatus = 'DRAFT' | 'VALIDATED' | 'POSTED' | 'REVERSED';
export type PeriodStatus = 'OPEN' | 'CLOSED';

export const FINANCIAL_EVENT_TYPES = [
  'PREMIUM_WRITTEN',
  'PREMIUM_ADJUSTED',
  'PREMIUM_REFUNDED',
  'CLAIM_RESERVE_CREATED',
  'CLAIM_RESERVE_CHANGED',
  'CLAIM_SETTLEMENT_APPROVED',
  'CLAIM_PAYMENT_REQUESTED',
  'CLAIM_PAYMENT_SUCCESS',
  'CLAIM_PAYMENT_FAILED',
  'REINSURANCE_PREMIUM_CEDED',
  'REINSURANCE_RECOVERY',
  'TAX_POSTED',
  'FEE_POSTED',
  'RECOVERY_RECORDED',
  'COMMISSION_EARNED',
  'COMMISSION_ADJUSTED',
  'COMMISSION_REVERSED',
  'COMMISSION_PAID',
] as const;

export type FinancialEventType = (typeof FINANCIAL_EVENT_TYPES)[number];

export type JournalNumberConfig = PolicyNumberConfig;

export function formatJournalNumber(
  cfg: JournalNumberConfig,
  nextSequence: number,
  year = new Date().getFullYear(),
): string {
  return formatPolicyNumber({ ...cfg, prefix: cfg.prefix || 'JRN' }, nextSequence, year);
}

export function scaleForCurrency(currencyCode: string): number {
  const zero = new Set(['VND', 'JPY', 'KRW']);
  return zero.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function buildFinancialEventIdempotencyKey(parts: {
  eventType: string;
  sourceModule: string;
  sourceId: string;
  clientKey?: string | null;
}): string {
  if (parts.clientKey) return parts.clientKey;
  return `${parts.eventType}:${parts.sourceModule}:${parts.sourceId}`;
}

export type AccountingEntrySide = {
  accountCode: string;
  side: 'DEBIT' | 'CREDIT';
  amountField?: 'amount' | 'adjustment' | 'tax' | 'fee';
  description?: string;
};

export type AccountingRuleDefinition = {
  match?: Record<string, string | number | boolean | null>;
  entries: AccountingEntrySide[];
  createReceivable?: boolean;
  createPayable?: boolean;
  receivableAccountCode?: string;
  payableAccountCode?: string;
};

export type ResolvedAccount = {
  id: string;
  accountCode: string;
  accountType: AccountType;
  name: string;
};

export type ProposedJournalLine = {
  lineNumber: number;
  accountId: string;
  accountCode: string;
  description: string;
  debitAmount: string;
  creditAmount: string;
  currencyCode: string;
  dimensions: Record<string, unknown>;
};

export type JournalProposal = {
  lines: ProposedJournalLine[];
  totalDebit: string;
  totalCredit: string;
  balanced: boolean;
  createReceivable: boolean;
  createPayable: boolean;
  trace: Record<string, unknown>;
};

export function assertPeriodOpen(status: PeriodStatus): void {
  if (status === 'CLOSED') {
    throw new Error('ACCOUNTING_PERIOD_CLOSED');
  }
}

export function assertJournalMutable(status: JournalStatus): void {
  if (status === 'POSTED' || status === 'REVERSED') {
    throw new Error('POSTED_JOURNAL_IMMUTABLE');
  }
}

export function assertCanPost(status: JournalStatus): void {
  if (status !== 'DRAFT' && status !== 'VALIDATED') {
    throw new Error('JOURNAL_NOT_POSTABLE');
  }
}

export function assertCanReverse(status: JournalStatus): void {
  if (status !== 'POSTED') {
    throw new Error('JOURNAL_NOT_REVERSIBLE');
  }
}

export function validateDoubleEntry(args: {
  currencyCode: string;
  lines: Array<{ debitAmount: string; creditAmount: string }>;
}): { totalDebit: string; totalCredit: string; balanced: boolean } {
  const scale = scaleForCurrency(args.currencyCode);
  let debit = moneyZero(args.currencyCode, scale);
  let credit = moneyZero(args.currencyCode, scale);
  for (const line of args.lines) {
    debit = moneyAdd(debit, moneyFromDecimal(line.debitAmount || '0', args.currencyCode, scale));
    credit = moneyAdd(credit, moneyFromDecimal(line.creditAmount || '0', args.currencyCode, scale));
  }
  return {
    totalDebit: moneyToDecimalString(debit),
    totalCredit: moneyToDecimalString(credit),
    balanced: debit.minor === credit.minor,
  };
}

export function assertBalancedJournal(args: {
  currencyCode: string;
  lines: Array<{ debitAmount: string; creditAmount: string }>;
}): { totalDebit: string; totalCredit: string } {
  const result = validateDoubleEntry(args);
  if (!result.balanced) {
    throw new Error('JOURNAL_UNBALANCED');
  }
  return { totalDebit: result.totalDebit, totalCredit: result.totalCredit };
}

export function matchRuleDefinition(
  definition: AccountingRuleDefinition,
  context: Record<string, unknown>,
): boolean {
  if (!definition.match || Object.keys(definition.match).length === 0) return true;
  for (const [key, expected] of Object.entries(definition.match)) {
    const actual = context[key];
    if (String(actual ?? '') !== String(expected ?? '')) return false;
  }
  return true;
}

export function selectHistoricalRuleVersion<T extends {
  status: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  versionNumber: number;
}>(versions: T[], asOf: Date): T | null {
  const eligible = versions
    .filter((v) => v.status === 'PUBLISHED')
    .filter((v) => v.effectiveFrom <= asOf)
    .filter((v) => !v.effectiveTo || v.effectiveTo >= asOf)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return eligible[0] ?? null;
}

function resolveAmount(
  field: AccountingEntrySide['amountField'],
  amounts: { amount: string; adjustment?: string; tax?: string; fee?: string },
): string {
  if (field === 'adjustment') return amounts.adjustment ?? amounts.amount;
  if (field === 'tax') return amounts.tax ?? '0';
  if (field === 'fee') return amounts.fee ?? '0';
  return amounts.amount;
}

export function buildJournalFromRule(args: {
  currencyCode: string;
  amounts: { amount: string; adjustment?: string; tax?: string; fee?: string };
  definition: AccountingRuleDefinition;
  accountsByCode: Map<string, ResolvedAccount>;
  dimensions?: Record<string, unknown>;
  description?: string;
  eventType: string;
  ruleCode: string;
}): JournalProposal {
  const scale = scaleForCurrency(args.currencyCode);
  const lines: ProposedJournalLine[] = [];
  let lineNumber = 1;

  for (const entry of args.definition.entries) {
    const raw = resolveAmount(entry.amountField, args.amounts);
    const money = moneyFromDecimal(raw, args.currencyCode, scale);
    if (money.minor === 0n) continue;

    const account = args.accountsByCode.get(entry.accountCode);
    if (!account) {
      throw new Error(`ACCOUNT_NOT_FOUND:${entry.accountCode}`);
    }

    const amountStr = moneyToDecimalString(money);
    const isDebit = entry.side === 'DEBIT';
    // Negative adjustment: flip sides
    const negative = money.minor < 0n;
    const abs = money.minor < 0n
      ? moneyToDecimalString({ ...money, minor: -money.minor })
      : amountStr;
    const debit = (!negative && isDebit) || (negative && !isDebit) ? abs : '0';
    const credit = (!negative && !isDebit) || (negative && isDebit) ? abs : '0';

    lines.push({
      lineNumber: lineNumber++,
      accountId: account.id,
      accountCode: account.accountCode,
      description: entry.description ?? args.description ?? args.eventType,
      debitAmount: debit === '0' ? moneyToDecimalString(moneyZero(args.currencyCode, scale)) : debit,
      creditAmount: credit === '0' ? moneyToDecimalString(moneyZero(args.currencyCode, scale)) : credit,
      currencyCode: args.currencyCode,
      dimensions: args.dimensions ?? {},
    });
  }

  const totals = validateDoubleEntry({ currencyCode: args.currencyCode, lines });
  if (!totals.balanced) {
    throw new Error('JOURNAL_UNBALANCED');
  }

  return {
    lines,
    totalDebit: totals.totalDebit,
    totalCredit: totals.totalCredit,
    balanced: true,
    createReceivable: Boolean(args.definition.createReceivable),
    createPayable: Boolean(args.definition.createPayable),
    trace: {
      eventType: args.eventType,
      ruleCode: args.ruleCode,
      amounts: args.amounts,
      entries: args.definition.entries,
      lines,
    },
  };
}

export function buildReversalLines(
  lines: Array<{
    accountId: string;
    accountCode: string;
    description: string | null;
    debitAmount: string;
    creditAmount: string;
    currencyCode: string;
    dimensions: Record<string, unknown>;
    reference: string | null;
  }>,
): ProposedJournalLine[] {
  return lines.map((line, idx) => ({
    lineNumber: idx + 1,
    accountId: line.accountId,
    accountCode: line.accountCode,
    description: `Reversal: ${line.description ?? ''}`.trim(),
    debitAmount: line.creditAmount,
    creditAmount: line.debitAmount,
    currencyCode: line.currencyCode,
    dimensions: line.dimensions ?? {},
  }));
}

export function findPeriodForDate<T extends { startsOn: Date; endsOn: Date; status: PeriodStatus }>(
  periods: T[],
  date: Date,
): T | null {
  return (
    periods.find((p) => p.startsOn <= date && p.endsOn >= date) ?? null
  );
}

/** Convert FX explicitly — never silent. */
export function convertCurrency(args: {
  amount: string;
  sourceCurrency: string;
  targetCurrency: string;
  rate: string;
}): { convertedAmount: string; trace: Record<string, unknown> } {
  if (args.sourceCurrency === args.targetCurrency) {
    return {
      convertedAmount: args.amount,
      trace: {
        sourceCurrency: args.sourceCurrency,
        targetCurrency: args.targetCurrency,
        rate: '1',
        converted: false,
      },
    };
  }
  const scale = scaleForCurrency(args.targetCurrency);
  const base = moneyFromDecimal(args.amount, args.targetCurrency, scale);
  const converted = moneyMulRate(base, args.rate, 'HALF_UP');
  return {
    convertedAmount: moneyToDecimalString(converted),
    trace: {
      sourceCurrency: args.sourceCurrency,
      targetCurrency: args.targetCurrency,
      rate: args.rate,
      sourceAmount: args.amount,
      convertedAmount: moneyToDecimalString(converted),
      converted: true,
    },
  };
}

export type AccountingAiExtensionPoint = {
  explainJournal?: unknown;
  anomalyAdvisory?: unknown;
  draftRuleSuggestion?: unknown;
};

export const accountingAiExtensionPoint: AccountingAiExtensionPoint = {};
