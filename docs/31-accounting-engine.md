# 31 — Accounting Engine

## Package

`@insuranex/accounting-engine` — pure, deterministic accounting logic with **no database or HTTP dependencies**. Nest `FinanceService` orchestrates persistence; the engine validates and proposes journals.

Money arithmetic reuses `@insuranex/rating-engine` (`moneyAdd`, `moneyMulRate`, `moneyFromDecimal`) — no IEEE float accumulation on ledger amounts.

## Financial event types

```text
PREMIUM_WRITTEN
PREMIUM_ADJUSTED
PREMIUM_REFUNDED
CLAIM_RESERVE_CREATED
CLAIM_RESERVE_CHANGED
CLAIM_SETTLEMENT_APPROVED
CLAIM_PAYMENT_REQUESTED
CLAIM_PAYMENT_SUCCESS
CLAIM_PAYMENT_FAILED
REINSURANCE_PREMIUM_CEDED
REINSURANCE_RECOVERY
TAX_POSTED
FEE_POSTED
RECOVERY_RECORDED
```

Phase 12 operational emitters use the premium, reserve, settlement, payment, and reinsurance ceded types. Others are extension hooks for future phases.

## Idempotency

```typescript
buildFinancialEventIdempotencyKey({
  eventType,
  sourceModule,
  sourceId,
  clientKey?, // optional override
})
// default: `${eventType}:${sourceModule}:${sourceId}`
```

Duplicate keys return the existing event/journal without double posting.

## Accounting rules

Rules are versioned configuration artifacts:

```typescript
type AccountingRuleDefinition = {
  match?: Record<string, string | number | boolean | null>;
  entries: AccountingEntrySide[];
  createReceivable?: boolean;
  createPayable?: boolean;
  receivableAccountCode?: string;
  payableAccountCode?: string;
};

type AccountingEntrySide = {
  accountCode: string;
  side: 'DEBIT' | 'CREDIT';
  amountField?: 'amount' | 'adjustment' | 'tax' | 'fee';
  description?: string;
};
```

`selectHistoricalRuleVersion(versions, asOf)` picks the published rule version effective on the event date — later publishes do not rewrite historical postings.

## Journal proposal

`buildJournalFromRule(rule, event, accounts)`:

1. Resolves account codes to tenant account IDs
2. Applies `amountField` selection from event payload
3. Builds proposed lines with dimensions from event metadata
4. Computes `totalDebit`, `totalCredit`, `balanced`
5. Returns `trace` for Studio display (`finance.accountingTrace`)

Unbalanced proposals fail before persistence.

## Status guards

| Function | Guard |
|----------|-------|
| `assertPeriodOpen` | Rejects posting into `CLOSED` periods |
| `assertJournalMutable` | Blocks edits on `POSTED` / `REVERSED` journals |
| `assertCanPost` | Only `DRAFT` or `VALIDATED` may post |
| `assertCanReverse` | Only `POSTED` journals may reverse |

## Journal numbering

`formatJournalNumber(config, nextSequence, year)` mirrors policy number formatting — seeded prefix `JRN`, year segment, zero-padded sequence. Allocation uses row-level locking on `journal_number_sequences`.

## Posting pipeline

```text
Financial event ingested
  → findPeriodForDate(periods, transactionDate)
  → assertPeriodOpen
  → select rule + version
  → buildJournalFromRule → DRAFT journal
  → validate balance
  → POSTED (auto-post default)
  → update financial_events.processingStatus
  → optional receivable / payable rows
```

Manual workflow: ingest with `autoPost: false`, validate, then `POST /finance/journals/:id/post`.

## Reversal

`buildReversalLines(originalLines)` swaps debit/credit on each line. Reversal creates a new journal linked via `journal_reversals`; original journal status becomes `REVERSED`. Reversals post into the **current open period**, not retroactively into the original period.

## Currency scale

`scaleForCurrency(currencyCode)` returns `0` for VND/JPY/KRW and `2` otherwise when formatting ledger decimals.

## Integration contract

Modules call `FinanceService.ingestEventInternal` with:

```typescript
{
  eventType: 'PREMIUM_WRITTEN',
  sourceModule: 'POLICY',
  sourceId: policyId,
  amount: '1234.56',
  currencyCode: 'USD',
  transactionDate: '2026-01-15T00:00:00Z',
  metadata: { policyId, policyNumber, productCode },
  idempotencyKey?: string,
  autoPost?: boolean, // default true
}
```

Failures surface as structured errors (`ACCOUNTING_RULE_NOT_FOUND`, `ACCOUNTING_PERIOD_CLOSED`) without corrupting operational state.

## AI readiness

The engine exposes trace payloads suitable for LLM explanation. AI agents must **not** invoke posting APIs directly without tool authorization and human-in-the-loop approval for production tenants.

## Out of scope

- Bank statement parsing or auto-matching
- Reconciliation engines
- IFRS 17 measurement models
- Automated tax determination beyond stub `tax_codes`
- Multi-entity consolidation eliminations
