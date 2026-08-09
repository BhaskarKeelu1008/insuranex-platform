# 27 — Settlement Engine

## Package

`@insuranex/settlement-engine`

Deterministic claim settlement calculation. No floating-point finance. No General Ledger.

## Pipeline order (fixed)

1. Assessment basis (assessed amount, else claimed)
2. Cover limit
3. Sublimit
4. Sum insured
5. Depreciation (foundation)
6. Deductible (`FIXED` | `PERCENTAGE` | `PER_OCCURRENCE`)
7. Excess (separate from deductible)
8. Recoveries
9. Salvage

→ **Approved settlement amount**

Components are configurable via `SettlementPipelineConfig`. Order is never rearranged.

## Versioning

Each calculation creates an immutable `settlement_versions` row with:

- inputs / config / result snapshots
- calculation trace (every step)
- optional reinsurance share foundation (gross / retention / ceded)

Recalculation creates **V(n+1)** — prior versions remain unchanged.

## Status lifecycle

`DRAFT → CALCULATED → REVIEW → APPROVAL_PENDING → APPROVED → PARTIALLY_PAID → PAID`

Also: `REJECTED`, `CANCELLED`. Distinct from claim status.

## Approval

Phase 6 rule engine may set `REQUIRE_APPROVAL` / `REFER` → `APPROVAL_PENDING`. No second approval engine.

## Reinsurance foundation

Uses Phase 9 allocation rates. Stores gross / retention / ceded with trace. **No reinsurance settlement posting.**

## AI

Advisory extension points only — never approve or alter amounts.
