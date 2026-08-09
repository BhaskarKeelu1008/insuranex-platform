import { describe, expect, it } from 'vitest';
import {
  assertBalancedJournal,
  buildJournalFromRule,
  formatJournalNumber,
  selectHistoricalRuleVersion,
} from '@insuranex/accounting-engine';

describe('Phase 12 finance helpers', () => {
  it('posts balanced premium and claim journals via same engine', () => {
    const accounts = new Map([
      ['1200', { id: '1', accountCode: '1200', accountType: 'ASSET' as const, name: 'AR' }],
      ['4100', { id: '2', accountCode: '4100', accountType: 'INCOME' as const, name: 'Premium' }],
      ['5100', { id: '3', accountCode: '5100', accountType: 'EXPENSE' as const, name: 'Claims' }],
      ['2100', { id: '4', accountCode: '2100', accountType: 'LIABILITY' as const, name: 'Payable' }],
    ]);
    const premium = buildJournalFromRule({
      currencyCode: 'USD',
      amounts: { amount: '100000' },
      definition: {
        entries: [
          { accountCode: '1200', side: 'DEBIT' },
          { accountCode: '4100', side: 'CREDIT' },
        ],
      },
      accountsByCode: accounts,
      eventType: 'PREMIUM_WRITTEN',
      ruleCode: 'PREMIUM',
    });
    expect(premium.balanced).toBe(true);
    expect(() =>
      assertBalancedJournal({
        currencyCode: 'USD',
        lines: premium.lines.map((l) => ({
          debitAmount: l.debitAmount,
          creditAmount: l.creditAmount,
        })),
      }),
    ).not.toThrow();

    const settlement = buildJournalFromRule({
      currencyCode: 'USD',
      amounts: { amount: '80000' },
      definition: {
        entries: [
          { accountCode: '5100', side: 'DEBIT' },
          { accountCode: '2100', side: 'CREDIT' },
        ],
        createPayable: true,
      },
      accountsByCode: accounts,
      eventType: 'CLAIM_SETTLEMENT_APPROVED',
      ruleCode: 'SETTLEMENT',
    });
    expect(settlement.totalDebit).toBe('80000.00');
    expect(formatJournalNumber({ prefix: 'JRN', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026)).toBe(
      'JRN-2026-000001',
    );
    expect(
      selectHistoricalRuleVersion(
        [
          {
            status: 'PUBLISHED',
            effectiveFrom: new Date('2026-01-01'),
            effectiveTo: new Date('2026-06-30'),
            versionNumber: 1,
          },
        ],
        new Date('2026-03-01'),
      )?.versionNumber,
    ).toBe(1);
  });
});
