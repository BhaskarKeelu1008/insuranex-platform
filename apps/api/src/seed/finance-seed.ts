/**
 * Phase 12 — Chart of Accounts, periods, accounting rules, journal sequences.
 */
import {
  accountingPeriods,
  accountingRules,
  accountingRuleVersions,
  chartOfAccounts,
  feeCodes,
  journalNumberSequences,
  taxCodes,
  type Database,
} from '@insuranex/database';
import { and, eq } from 'drizzle-orm';

const ACCOUNTS: Array<{
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  parent?: string;
}> = [
  { code: '1000', name: 'Assets', type: 'ASSET' },
  { code: '1100', name: 'Bank Clearing', type: 'ASSET', parent: '1000' },
  { code: '1200', name: 'Premium Receivable', type: 'ASSET', parent: '1000' },
  { code: '2000', name: 'Liabilities', type: 'LIABILITY' },
  { code: '2100', name: 'Claims Payable', type: 'LIABILITY', parent: '2000' },
  { code: '2200', name: 'Claims Reserve', type: 'LIABILITY', parent: '2000' },
  { code: '2300', name: 'Reinsurance Payable', type: 'LIABILITY', parent: '2000' },
  { code: '4000', name: 'Income', type: 'INCOME' },
  { code: '4100', name: 'Gross Written Premium', type: 'INCOME', parent: '4000' },
  { code: '4200', name: 'Fee Income', type: 'INCOME', parent: '4000' },
  { code: '5000', name: 'Expenses', type: 'EXPENSE' },
  { code: '5100', name: 'Claims Expense', type: 'EXPENSE', parent: '5000' },
  { code: '4300', name: 'Ceded Premium', type: 'EXPENSE', parent: '5000' },
  { code: '5200', name: 'Commission Expense', type: 'EXPENSE', parent: '5000' },
  { code: '2400', name: 'Commission Payable', type: 'LIABILITY', parent: '2000' },
];

type RuleSeed = {
  code: string;
  name: string;
  eventType: string;
  definition: Record<string, unknown>;
};

const RULES: RuleSeed[] = [
  {
    code: 'PREMIUM_WRITTEN',
    name: 'Premium written',
    eventType: 'PREMIUM_WRITTEN',
    definition: {
      entries: [
        { accountCode: '1200', side: 'DEBIT' },
        { accountCode: '4100', side: 'CREDIT' },
      ],
      createReceivable: true,
    },
  },
  {
    code: 'PREMIUM_ADJUSTED',
    name: 'Premium adjustment',
    eventType: 'PREMIUM_ADJUSTED',
    definition: {
      entries: [
        { accountCode: '1200', side: 'DEBIT', amountField: 'adjustment' },
        { accountCode: '4100', side: 'CREDIT', amountField: 'adjustment' },
      ],
      createReceivable: true,
    },
  },
  {
    code: 'CLAIM_RESERVE',
    name: 'Claim reserve',
    eventType: 'CLAIM_RESERVE_CREATED',
    definition: {
      entries: [
        { accountCode: '5100', side: 'DEBIT' },
        { accountCode: '2200', side: 'CREDIT' },
      ],
    },
  },
  {
    code: 'CLAIM_RESERVE_CHANGE',
    name: 'Claim reserve change',
    eventType: 'CLAIM_RESERVE_CHANGED',
    definition: {
      entries: [
        { accountCode: '5100', side: 'DEBIT', amountField: 'adjustment' },
        { accountCode: '2200', side: 'CREDIT', amountField: 'adjustment' },
      ],
    },
  },
  {
    code: 'CLAIM_SETTLEMENT',
    name: 'Claim settlement approved',
    eventType: 'CLAIM_SETTLEMENT_APPROVED',
    definition: {
      entries: [
        { accountCode: '2200', side: 'DEBIT' },
        { accountCode: '2100', side: 'CREDIT' },
      ],
      createPayable: true,
    },
  },
  {
    code: 'CLAIM_PAYMENT',
    name: 'Claim payment success',
    eventType: 'CLAIM_PAYMENT_SUCCESS',
    definition: {
      entries: [
        { accountCode: '2100', side: 'DEBIT' },
        { accountCode: '1100', side: 'CREDIT' },
      ],
    },
  },
  {
    code: 'REINSURANCE_CEDED',
    name: 'Reinsurance premium ceded',
    eventType: 'REINSURANCE_PREMIUM_CEDED',
    definition: {
      entries: [
        { accountCode: '4300', side: 'DEBIT' },
        { accountCode: '2300', side: 'CREDIT' },
      ],
      createPayable: true,
    },
  },
  {
    code: 'COMMISSION_EARNED',
    name: 'Commission earned',
    eventType: 'COMMISSION_EARNED',
    definition: {
      entries: [
        { accountCode: '5200', side: 'DEBIT' },
        { accountCode: '2400', side: 'CREDIT' },
      ],
      createPayable: true,
    },
  },
  {
    code: 'COMMISSION_ADJUSTED',
    name: 'Commission adjusted',
    eventType: 'COMMISSION_ADJUSTED',
    definition: {
      entries: [
        { accountCode: '5200', side: 'DEBIT', amountField: 'adjustment' },
        { accountCode: '2400', side: 'CREDIT', amountField: 'adjustment' },
      ],
      createPayable: true,
    },
  },
  {
    code: 'COMMISSION_REVERSED',
    name: 'Commission reversed',
    eventType: 'COMMISSION_REVERSED',
    definition: {
      entries: [
        { accountCode: '2400', side: 'DEBIT' },
        { accountCode: '5200', side: 'CREDIT' },
      ],
    },
  },
];

export async function seedTenantFinance(
  db: Database,
  opts: { tenantId: string; userId?: string; currencyCode?: string },
): Promise<void> {
  const year = new Date().getFullYear();

  const [seq] = await db
    .select()
    .from(journalNumberSequences)
    .where(eq(journalNumberSequences.tenantId, opts.tenantId))
    .limit(1);
  if (!seq) {
    await db.insert(journalNumberSequences).values({
      tenantId: opts.tenantId,
      prefix: 'JRN',
      includeYear: true,
      padding: 6,
      lastSequence: 0,
      yearKey: year,
    });
  }

  const codeToId = new Map<string, string>();
  for (const acc of ACCOUNTS) {
    const [existing] = await db
      .select()
      .from(chartOfAccounts)
      .where(
        and(eq(chartOfAccounts.tenantId, opts.tenantId), eq(chartOfAccounts.accountCode, acc.code)),
      )
      .limit(1);
    if (existing) {
      codeToId.set(acc.code, existing.id);
      continue;
    }
    const [row] = await db
      .insert(chartOfAccounts)
      .values({
        tenantId: opts.tenantId,
        accountCode: acc.code,
        name: acc.name,
        nameKey: `finance.account.${acc.code}`,
        accountType: acc.type,
        parentAccountId: acc.parent ? codeToId.get(acc.parent) ?? null : null,
        currencyCode: opts.currencyCode ?? null,
        createdBy: opts.userId ?? null,
      })
      .returning();
    codeToId.set(acc.code, row!.id);
  }

  // Backfill parent links if inserted out of order
  for (const acc of ACCOUNTS.filter((a) => a.parent)) {
    const id = codeToId.get(acc.code);
    const parentId = codeToId.get(acc.parent!);
    if (id && parentId) {
      await db
        .update(chartOfAccounts)
        .set({ parentAccountId: parentId })
        .where(eq(chartOfAccounts.id, id));
    }
  }

  for (let m = 1; m <= 12; m++) {
    const code = `${year}-${String(m).padStart(2, '0')}`;
    const [existing] = await db
      .select()
      .from(accountingPeriods)
      .where(and(eq(accountingPeriods.tenantId, opts.tenantId), eq(accountingPeriods.periodCode, code)))
      .limit(1);
    if (existing) continue;
    const startsOn = new Date(Date.UTC(year, m - 1, 1));
    const endsOn = new Date(Date.UTC(year, m, 0, 23, 59, 59));
    await db.insert(accountingPeriods).values({
      tenantId: opts.tenantId,
      periodCode: code,
      name: code,
      startsOn,
      endsOn,
      status: 'OPEN',
    });
  }

  for (const rule of RULES) {
    const [existing] = await db
      .select()
      .from(accountingRules)
      .where(and(eq(accountingRules.tenantId, opts.tenantId), eq(accountingRules.code, rule.code)))
      .limit(1);
    if (existing) continue;
    const [created] = await db
      .insert(accountingRules)
      .values({
        tenantId: opts.tenantId,
        code: rule.code,
        name: rule.name,
        eventType: rule.eventType,
        status: 'PUBLISHED',
        currentVersionNumber: 1,
        createdBy: opts.userId ?? null,
      })
      .returning();
    await db.insert(accountingRuleVersions).values({
      tenantId: opts.tenantId,
      ruleId: created!.id,
      versionNumber: 1,
      status: 'PUBLISHED',
      effectiveFrom: new Date(Date.UTC(year, 0, 1)),
      definition: rule.definition,
      publishedAt: new Date(),
      createdBy: opts.userId ?? null,
    });
  }

  const [tax] = await db
    .select()
    .from(taxCodes)
    .where(and(eq(taxCodes.tenantId, opts.tenantId), eq(taxCodes.code, 'VAT')))
    .limit(1);
  if (!tax) {
    await db.insert(taxCodes).values({
      tenantId: opts.tenantId,
      code: 'VAT',
      name: 'VAT foundation',
      rate: '0.10',
      taxAccountCode: '2300',
      effectiveFrom: new Date(Date.UTC(year, 0, 1)),
    });
  }

  const [fee] = await db
    .select()
    .from(feeCodes)
    .where(and(eq(feeCodes.tenantId, opts.tenantId), eq(feeCodes.code, 'POLICY_FEE')))
    .limit(1);
  if (!fee) {
    await db.insert(feeCodes).values({
      tenantId: opts.tenantId,
      code: 'POLICY_FEE',
      name: 'Policy fee',
      incomeAccountCode: '4200',
    });
  }
}
