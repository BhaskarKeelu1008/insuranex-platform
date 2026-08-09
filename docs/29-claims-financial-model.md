# 29 — Claims Financial Model

## Distinct amounts

| Concept | Meaning |
|---------|---------|
| Claimed | FNOL / claimed loss |
| Assessed | Assessment result |
| Eligible | Coverage-engine foundation (pre-settlement) |
| Reserve | Separate estimate — **not overwritten by settlement** |
| Approved settlement | Settlement-engine net after limits/deductibles/etc. |
| Paid | Sum of SUCCESS payments |
| Outstanding | Approved − paid (per settlement version) |

## Example

Claimed 100,000 → Assessed 90,000 → Deductible 10,000 → Approved 80,000 → Paid 50,000 → Outstanding 30,000.

## Closure

Not automatic on settlement approval.

Eligible when:

- settlements are PAID / CANCELLED / REJECTED
- no pending payments
- outstanding = 0

`POST /claims/:id/close` enforces this.

## Out of scope (Phase 11)

General Ledger, chart of accounts, journal entries, bank APIs, payment gateways, reinsurance settlement, commission/tax accounting.
