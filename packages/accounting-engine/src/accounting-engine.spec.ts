import { describe, expect, it } from 'vitest';
import {
  assertBalancedJournal,
  assertPeriodOpen,
  assertJournalMutable,
  buildFinancialEventIdempotencyKey,
  buildJournalFromRule,
  buildReversalLines,
  formatJournalNumber,
  selectHistoricalRuleVersion,
  validateDoubleEntry,
} from './index';

describe('accounting-engine', () => {
  it('formats journal numbers', () => {
    expect(
      formatJournalNumber({ prefix: 'JRN', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026),
    ).toBe('JRN-2026-000001');
  });

  it('enforces double-entry balance', () => {
    const ok = validateDoubleEntry({
      currencyCode: 'USD',
      lines: [
        { debitAmount: '100000', creditAmount: '0' },
        { debitAmount: '0', creditAmount: '100000' },
      ],
    });
    expect(ok.balanced).toBe(true);
    expect(() =>
      assertBalancedJournal({
        currencyCode: 'USD',
        lines: [
          { debitAmount: '100000', creditAmount: '0' },
          { debitAmount: '0', creditAmount: '90000' },
        ],
      }),
    ).toThrow('JOURNAL_UNBALANCED');
  });

  it('builds premium journal from rule (Motor/Property/Drone same path)', () => {
    const accounts = new Map([
      [
        '1200',
        { id: 'a1', accountCode: '1200', accountType: 'ASSET' as const, name: 'Premium Receivable' },
      ],
      [
        '4100',
        { id: 'a2', accountCode: '4100', accountType: 'INCOME' as const, name: 'Gross Premium' },
      ],
    ]);
    for (const lob of ['MOTOR', 'PROPERTY', 'DRONE']) {
      const proposal = buildJournalFromRule({
        currencyCode: 'USD',
        amounts: { amount: '100000' },
        definition: {
          match: { lob },
          entries: [
            { accountCode: '1200', side: 'DEBIT' },
            { accountCode: '4100', side: 'CREDIT' },
          ],
          createReceivable: true,
        },
        accountsByCode: accounts,
        eventType: 'PREMIUM_WRITTEN',
        ruleCode: 'PREMIUM_WRITTEN',
        dimensions: { lob },
      });
      expect(proposal.balanced).toBe(true);
      expect(proposal.totalDebit).toBe('100000.00');
      expect(proposal.lines).toHaveLength(2);
    }
  });

  it('builds endorsement adjustment and claim payment journals', () => {
    const accounts = new Map([
      ['1200', { id: 'a1', accountCode: '1200', accountType: 'ASSET' as const, name: 'Receivable' }],
      ['4100', { id: 'a2', accountCode: '4100', accountType: 'INCOME' as const, name: 'Premium' }],
      ['2100', { id: 'a3', accountCode: '2100', accountType: 'LIABILITY' as const, name: 'Claims Payable' }],
      ['1100', { id: 'a4', accountCode: '1100', accountType: 'ASSET' as const, name: 'Bank Clearing' }],
    ]);
    const adj = buildJournalFromRule({
      currencyCode: 'USD',
      amounts: { amount: '20000', adjustment: '20000' },
      definition: {
        entries: [
          { accountCode: '1200', side: 'DEBIT', amountField: 'adjustment' },
          { accountCode: '4100', side: 'CREDIT', amountField: 'adjustment' },
        ],
      },
      accountsByCode: accounts,
      eventType: 'PREMIUM_ADJUSTED',
      ruleCode: 'PREMIUM_ADJUSTED',
    });
    expect(adj.totalDebit).toBe('20000.00');

    const pay = buildJournalFromRule({
      currencyCode: 'USD',
      amounts: { amount: '80000' },
      definition: {
        entries: [
          { accountCode: '2100', side: 'DEBIT' },
          { accountCode: '1100', side: 'CREDIT' },
        ],
      },
      accountsByCode: accounts,
      eventType: 'CLAIM_PAYMENT_SUCCESS',
      ruleCode: 'CLAIM_PAYMENT',
    });
    expect(pay.totalCredit).toBe('80000.00');
  });

  it('reverses lines and guards period/posted immutability', () => {
    const reversed = buildReversalLines([
      {
        accountId: 'a1',
        accountCode: '1200',
        description: 'Premium',
        debitAmount: '100.00',
        creditAmount: '0.00',
        currencyCode: 'USD',
        dimensions: {},
        reference: null,
      },
      {
        accountId: 'a2',
        accountCode: '4100',
        description: 'Income',
        debitAmount: '0.00',
        creditAmount: '100.00',
        currencyCode: 'USD',
        dimensions: {},
        reference: null,
      },
    ]);
    expect(reversed[0]?.debitAmount).toBe('0.00');
    expect(reversed[0]?.creditAmount).toBe('100.00');
    expect(() => assertPeriodOpen('CLOSED')).toThrow('ACCOUNTING_PERIOD_CLOSED');
    expect(() => assertJournalMutable('POSTED')).toThrow('POSTED_JOURNAL_IMMUTABLE');
  });

  it('selects historical rule version by effective date', () => {
    const v1 = {
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-01-01'),
      effectiveTo: new Date('2026-06-30T23:59:59Z'),
      versionNumber: 1,
    };
    const v2 = {
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-07-01'),
      effectiveTo: null,
      versionNumber: 2,
    };
    expect(selectHistoricalRuleVersion([v1, v2], new Date('2026-03-15'))?.versionNumber).toBe(1);
    expect(selectHistoricalRuleVersion([v1, v2], new Date('2026-08-01'))?.versionNumber).toBe(2);
  });

  it('builds stable idempotency keys', () => {
    expect(
      buildFinancialEventIdempotencyKey({
        eventType: 'PREMIUM_WRITTEN',
        sourceModule: 'POLICY',
        sourceId: 'p1',
      }),
    ).toBe('PREMIUM_WRITTEN:POLICY:p1');
  });

  it('keeps currency explicit across VND/USD/INR without silent conversion', () => {
    const accounts = new Map([
      ['1200', { id: 'a1', accountCode: '1200', accountType: 'ASSET' as const, name: 'AR' }],
      ['4100', { id: 'a2', accountCode: '4100', accountType: 'INCOME' as const, name: 'Premium' }],
    ]);
    for (const currencyCode of ['VND', 'USD', 'INR']) {
      const proposal = buildJournalFromRule({
        currencyCode,
        amounts: { amount: currencyCode === 'VND' ? '100000' : '100000.00' },
        definition: {
          entries: [
            { accountCode: '1200', side: 'DEBIT' },
            { accountCode: '4100', side: 'CREDIT' },
          ],
        },
        accountsByCode: accounts,
        eventType: 'PREMIUM_WRITTEN',
        ruleCode: 'PREMIUM_WRITTEN',
      });
      expect(proposal.lines.every((l) => l.currencyCode === currencyCode)).toBe(true);
      expect(proposal.balanced).toBe(true);
    }
  });
});
