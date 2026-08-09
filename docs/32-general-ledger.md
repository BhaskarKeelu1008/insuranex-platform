# 32 — General Ledger

## Purpose

The General Ledger (GL) is the **posted journal aggregate** — account balances derived exclusively from `POSTED` journal lines. Draft and reversed journals do not affect GL, trial balance, or account statements.

Phase 12 delivers read APIs and Studio screens for ledger inspection, trial balance, and account statements. No external GL export or statutory reporting packs yet.

## Data model

```text
journals (header)
  ├── journal_number, journal_date, accounting_period_id
  ├── status: DRAFT → VALIDATED → POSTED → REVERSED
  ├── financial_event_id (optional trace)
  └── accounting_trace (JSON)

journal_lines
  ├── account_id, account_code
  ├── debit_amount, credit_amount (numeric strings)
  ├── currency_code
  └── dimensions (JSON — policyId, claimId, etc.)

journal_reversals
  └── original_journal_id ↔ reversal_journal_id
```

Posted lines are immutable. Corrections flow through reversal + replacement event, never silent edits.

## General ledger balances

`GET /finance/gl` aggregates posted lines per account:

| Column | Meaning |
|--------|---------|
| openingBalance | Foundation stub (0 in Phase 12 — no opening balance import) |
| debit | Sum of debits in scope |
| credit | Sum of credits in scope |
| closingBalance | debit − credit (asset/expense orientation) |

Filter by `periodId` to scope balances to a single accounting period.

## Trial balance

`GET /finance/trial-balance?periodId=` sums debits and credits per account for posted journals.

Returns:

- `items[]` — per-account debit, credit, balance
- `totals.balanced` — true when Σ debits = Σ credits
- `totalDebit`, `totalCredit` — control totals

The finance dashboard surfaces `trialBalanceBalanced` as a health indicator.

## Account statement

`GET /finance/accounts/:id/statement` lists posted movements for one account in date order with **running balance**:

```text
date | journal_number | description | debit | credit | running_balance
```

Empty result when no posted activity — distinct from CoA account not found.

## Dimensions

Line-level `dimensions` enable future analytical GL (by product, LOB, channel, claim). Phase 12 stores dimensions from event metadata but does not provide pivot reporting or budget vs actual.

Example dimensions populated by emitters:

- `policyId`, `policyNumber`, `productCode`
- `claimId`, `claimNumber`
- `settlementId`, `allocationId`

## Receivables & payables sub-ledgers

Operational sub-ledgers complement — not replace — GL control accounts:

| Sub-ledger | Control account | Created when |
|------------|-----------------|--------------|
| Receivables | 1200 Premium Receivable | Premium rules with `createReceivable` |
| Payables | 2100 / 2300 | Settlement / RI rules with `createPayable` |

Outstanding AR/AP on the dashboard come from sub-ledger sums; GL control accounts should reconcile after full cash application (future phase).

## Finance dashboard metrics

`GET /finance/dashboard` combines trial balance and sub-ledgers:

| Metric | Source |
|--------|--------|
| Gross written premium | Credit balance on 4100 |
| Premium receivable | Debit balance on 1200 |
| Claims expense | Debit balance on 5100 |
| Claims payable | Credit balance on 2100 |
| Reinsurance ceded | Debit balance on 4300 |
| Outstanding receivables | Sum of open receivable rows |
| Outstanding payables | Sum of open payable rows |

## APIs

```text
GET  /finance/dashboard
GET  /finance/accounts
POST /finance/accounts
GET  /finance/periods
POST /finance/periods
POST /finance/periods/:id/close
POST /finance/periods/:id/reopen
GET  /finance/rules
POST /finance/rules
GET  /finance/events
POST /finance/events          # manual / test ingest
GET  /finance/journals
GET  /finance/journals/:id
POST /finance/journals/:id/post
POST /finance/journals/:id/reverse
GET  /finance/gl
GET  /finance/trial-balance
GET  /finance/accounts/:id/statement
GET  /finance/receivables
GET  /finance/payables
```

All routes are tenant-scoped and permission-gated (`finance.*` catalog).

## Audit & traceability

Every journal links to a financial event (when ingested automatically) and stores `accounting_trace` from the engine proposal. Reversals preserve bidirectional links. Period close/reopen and manual post actions write audit events.

Studio displays `finance.accountingTrace` for operator transparency.

## FX foundation

Amounts post in the event currency. Cross-currency journals, revaluation, and translation reserves are not implemented. `currencyCode` on accounts is an optional constraint for future multi-currency tenants.

## AI advisory extension points

AI may summarize period-end trial balance, flag unbalanced journals, or explain dimension breakdowns — read-only. AI must not close periods, post adjusting entries, or modify posted lines.

## Out of scope

- Bank feed ingestion and automated reconciliation
- Payment gateway settlement files
- Statutory GL mapping (local GAAP / IFRS packs)
- IFRS 17 CSM / risk adjustment ledger accounts
- Full reinsurance technical account settlement
- Inter-company due-to/due-from elimination
- Fixed asset sub-ledger and depreciation runs
