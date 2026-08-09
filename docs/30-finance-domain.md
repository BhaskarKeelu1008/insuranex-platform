# 30 — Finance Domain

## Purpose

Phase 12 introduces a **tenant-scoped Finance / Accounting / General Ledger** domain. Business engines (policy issuance, endorsements, claims, reinsurance) emit **financial events**; the accounting engine maps those events to **double-entry journals** and maintains receivables, payables, and posted ledger balances.

The domain is configuration-driven: chart of accounts, accounting periods, and event-to-journal rules are tenant artifacts — not hard-coded LOB logic.

## Core entities

| Entity | Role |
|--------|------|
| Chart of Accounts (CoA) | Hierarchical account registry with `ASSET \| LIABILITY \| EQUITY \| INCOME \| EXPENSE` types |
| Accounting period | Posting window (`OPEN` / `CLOSED`) — journals cannot post into closed periods |
| Accounting rule | Maps `eventType` → journal line template (debit/credit account codes, optional AR/AP hooks) |
| Financial event | Idempotent business signal from policy / claims / reinsurance modules |
| Journal | Double-entry header + lines with status lifecycle and accounting trace |
| Receivable | Premium AR foundation linked to source events |
| Payable | Claims / reinsurance AP foundation linked to source events |

## Chart of Accounts

Each tenant maintains its own CoA. Accounts support:

- Stable `accountCode` (e.g. `1200` Premium Receivable)
- Localized `nameKey` (`finance.account.{code}`) resolved via Experience Engine
- Parent hierarchy (Assets → Premium Receivable)
- Optional currency constraint (FX foundation stub)

Seeded demo accounts (see `finance-seed.ts`):

```text
1000 Assets
  1100 Bank Clearing
  1200 Premium Receivable
2000 Liabilities
  2100 Claims Payable
  2200 Claims Reserve
  2300 Reinsurance Payable
4000 Income
  4100 Gross Written Premium
  4200 Fee Income
5000 Expenses
  4300 Ceded Premium
  5100 Claims Expense
```

## Accounting periods

Monthly periods are seeded for the current calendar year. Posting resolves the period containing the event `transactionDate`. Closed periods reject new journals (`ACCOUNTING_PERIOD_CLOSED`).

Period close/reopen is an explicit operator action with audit.

## Financial events

Events are the **integration boundary** between operational modules and finance. Each event carries:

- `eventType` — canonical enum (see accounting-engine doc)
- `sourceModule` + `sourceId` — trace back to policy, claim, settlement, allocation
- `amount`, `currencyCode`, `transactionDate`
- Optional `adjustment`, `tax`, `fee` metadata fields for rule amount selection
- `idempotencyKey` — duplicate ingestion returns the existing journal

Operational emitters (Phase 12):

| Module | Events |
|--------|--------|
| Policies | `PREMIUM_WRITTEN` on issuance |
| Policy transactions | `PREMIUM_ADJUSTED` on endorsement premium delta |
| Claims | `CLAIM_RESERVE_CREATED`, `CLAIM_RESERVE_CHANGED` |
| Settlements | `CLAIM_SETTLEMENT_APPROVED`, `CLAIM_PAYMENT_SUCCESS` |
| Reinsurance | `REINSURANCE_PREMIUM_CEDED` on allocation |

Phase 11 payment/settlement engines remain authoritative for claim amounts; finance records ledger impact only.

## Receivables & payables

Sub-ledgers track operational balances without replacing the GL:

- **Receivables** — created when rules set `createReceivable: true` (premium events). Tracks original, paid, outstanding.
- **Payables** — created when rules set `createPayable: true` (settlement / reinsurance ceded). Tracks approved vs paid.

These foundations support future bank reconciliation and cash application — not implemented in Phase 12.

## Premium / claims / reinsurance accounting

| Business action | Typical journal |
|-----------------|-----------------|
| Policy issued | Dr Premium Receivable / Cr Gross Written Premium |
| Endorsement adjustment | Dr/Cr Premium Receivable & GWP by delta |
| Claim reserve set/changed | Dr Claims Expense / Cr Claims Reserve |
| Settlement approved | Dr Claims Reserve / Cr Claims Payable |
| Claim payment success | Dr Claims Payable / Cr Bank Clearing |
| Reinsurance ceded premium | Dr Ceded Premium / Cr Reinsurance Payable |

Exact postings come from published accounting rules, not inline module code.

## Integration architecture

```text
Policy / Claims / Reinsurance service
  → FinanceService.ingestEventInternal({ eventType, sourceModule, sourceId, amount, ... })
    → financial_events (idempotent)
    → select rule version by effective date
    → buildJournalFromRule (accounting-engine)
    → journals + journal_lines
    → optional receivables / payables
    → auto-post (default) or manual post
```

Nest controllers orchestrate persistence; `@insuranex/accounting-engine` owns pure journal math, balance checks, reversal line generation, and period guards.

## Dimensions & FX foundation

Journal lines carry a `dimensions` JSON bag (policyId, claimId, productCode, etc.) for analytical reporting. No full dimensional GL reporting UI yet.

FX: accounts may declare `currencyCode`; `scaleForCurrency` handles zero-decimal currencies (VND, JPY). No live FX rates or multi-currency revaluation.

## Tax & fee codes

`tax_codes` and `fee_codes` tables are extension stubs (VAT foundation, policy fee → Fee Income). Full tax engine and statutory reporting are out of scope.

## AI advisory extension points

AI may explain trial balance variances, suggest rule drafts, or summarize ledger activity — **advisory only**. AI must not post journals, close periods, reverse entries, or override deterministic accounting rules without human authorization and audit.

## Studio UI

Admin Studio exposes Finance navigation: dashboard metrics, CoA, periods, rules, events, journals, GL balances, trial balance, account statement, receivables, payables. Labels resolve through `platform-messages` (`finance.*` keys).

## Out of scope (Phase 12)

- Bank API integration and cash management
- Bank reconciliation and payment file import
- Full tax engine, statutory filings, and multi-jurisdiction compliance
- IFRS 17 / contract boundary measurement
- Full reinsurance settlement, bordereaux, and RI cash cycles
- Commission accounting and producer statements
- Budgeting, consolidation, and inter-company eliminations
