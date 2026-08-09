# 34 — Commission Engine

## Purpose

Phase 13 introduces a **deterministic commission engine** (`@insuranex/commission-engine`) that calculates producer commissions from published rule definitions, persists auditable transactions, builds period statements, tracks payables, and optionally posts finance events.

Commission calculation is separate from distribution master data and finance posting — each layer has a clear boundary.

## Core entities

| Entity | Role |
|--------|------|
| Commission rule | Named, versioned rule header with lifecycle status |
| Rule version | Effective-dated JSON definition (match, basis, rate, tiers, splits, overrides) |
| Commission tier | Stepped rate/fixed bands on basis amount |
| Commission split | Share allocation by producer role within a rule version |
| Commission transaction | Idempotent earned/adjustment/reversal/refund entry per policy event |
| Transaction component | Per-producer share line within a transaction |
| Commission statement | Producer period rollup (earned, adjustments, reversals, net) |
| Commission payable | Sub-ledger balance owed to producer (mirrors finance AP pattern) |

## Rule definition

Published rule versions carry a declarative `definition` JSON bag interpreted by `@insuranex/commission-engine`:

- **Match criteria** — product, LOB, channel, producer type, effective dates
- **Basis** — `GROSS_PREMIUM | NET_PREMIUM | PREMIUM_AFTER_DISCOUNT | PREMIUM_AFTER_TAX | FIXED_AMOUNT`
- **Rate / fixed amount** — flat percentage or fixed commission
- **Tiers** — min/max amount bands with rate or fixed overrides
- **Splits** — share rates by producer role (PRIMARY, AGENCY, etc.)
- **Overrides** — conditional adjustments (future extension)

Rule lifecycle: `DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED → SUPERSEDED → RETIRED`.

Version selection uses effective dating — historical policies resolve the rule version active at transaction time.

## Calculation triggers

| Source event | Transaction type | Typical use |
|--------------|------------------|-------------|
| `POLICY_ISSUED` | `EARNED` | Initial commission on new business |
| `ENDORSEMENT` | `ADJUSTMENT` | Premium delta commission |
| `CANCELLATION` | `REVERSAL` / `REFUND` | Clawback or partial refund |
| `MANUAL` | Any | Operator-initiated correction |

Calculation is idempotent via `idempotencyKey` — duplicate requests return the existing transaction.

Each transaction stores:

- Basis amount, rate, commission amount, currency
- `calculationTrace` JSON for audit
- `producerSnapshot` frozen at calculation time
- Link to `commissionRuleVersionId`

## Endorsements and cancellations

- **Endorsements** — `calculateAdjustmentCommission` applies premium delta against the historical rule version; may produce negative adjustments.
- **Cancellations** — reversal transactions reference `reversedTransactionId`; amounts computed via `buildReversalAmount`.

Finance integration (when `autoPostFinance: true`) emits `COMMISSION_EARNED`, `COMMISSION_ADJUSTED`, `COMMISSION_REVERSED`, or `COMMISSION_PAID` events.

## Statements

Period statements aggregate transactions for a producer and `periodCode` (`YYYY-MM`):

- `totalEarned`, `totalAdjustments`, `totalReversals`, `netAmount`
- Line items JSON for drill-down
- Built via `POST /commission/statements` with `producerId` + `periodCode`

## Payables

Each calculated transaction may create a commission payable:

- Original amount, paid amount, outstanding amount
- Status: `CALCULATED → APPROVED → PAYABLE → PAID → REVERSED`
- Due date metadata (no bank payment execution in Phase 13)

## Finance integration

Commission finance events post to:

- **5200 Commission Expense** (debit on earn/adjust)
- **2400 Commission Payable** (credit on earn; debit on pay/reversal)

Exact journal lines come from published accounting rules — not inline commission code. See [docs/30-finance-domain.md](./30-finance-domain.md).

## API surface

| Method | Path | Permission |
|--------|------|------------|
| GET/POST | `/commission/rules` | `COMMISSION:VIEW` / `CREATE` |
| POST | `/commission/rules/:id/publish` | `COMMISSION:EDIT` |
| GET | `/commission/transactions` | `COMMISSION:VIEW` |
| POST | `/commission/calculate` | `COMMISSION:CALCULATE` |
| GET/POST | `/commission/statements` | `COMMISSION:REPORT_VIEW` |
| GET | `/commission/payables` | `COMMISSION:VIEW` |
| GET | `/commission/policies/:policyId` | `COMMISSION:VIEW` |

## Studio UI

Admin Studio exposes Commission navigation: rules (with publish action), transactions, statements, payables. Policy detail includes a compact commission summary when the user has `COMMISSION:VIEW`.

## AI advisory extension points

AI may explain commission variances, draft rule definitions, or summarize producer statements — **advisory only**. AI must not calculate, publish rules, reverse transactions, or post finance events without human authorization.

## Out of scope (Phase 13)

- **Renewal** commission schedules and auto-recalculation on renewal bind
- **Customer Portal** commission visibility
- **WhatsApp** commission notifications
- **Bank commission payments** — payment files, ACH/wire integration, reconciliation
- Clawback automation tied to premium collection status
- Multi-currency commission conversion and FX gain/loss
