# 26 — Coverage Engine

## Package

`@insuranex/coverage-engine`

Reusable for Claims, future Underwriting, and AI explanation (advisory). Deterministic; no arbitrary JS/SQL.

## Inputs

- Policy status, effective/expiry, loss date, currency
- Covers (selected, limit, deductible, sum insured, claimed amount)
- Risk presence
- Optional loss type
- Optional Phase 6 business rules + context

## Outputs

Overall: `ELIGIBLE` | `NOT_ELIGIBLE` | `REFER`

Per cover: claimed / limit / deductible / eligible amount foundation + reasons.

Full **calculation trace** stored on the claim.

## Policy eligibility

Server-side only:

- Policy exists and belongs to tenant
- Status claimable (`ISSUED` / `ACTIVE`)
- Loss date within policy period
- Version / risk / cover resolution

## Limits & deductibles

Money via `@insuranex/rating-engine` (integer minor units; no IEEE float finance).

Example:

| Input | Value |
|-------|-------|
| Claimed | 100,000 |
| Deductible | 10,000 |
| Eligible foundation | 90,000 |

Limits / sum insured cap working amount before deductible. This is **not** final settlement.

## Rules

Reuses `@insuranex/rule-engine` `evaluateRules`. Actions may map to `REFER`, `REQUIRE_APPROVAL` → overall `REFER`, or `REJECT` → `NOT_ELIGIBLE`. No second rule engine.

## Claim API

`POST /claims/:id/coverage/verify` — re-runs verification, updates current coverage fields/trace, appends `COVERAGE_VERIFIED` event (history preserved via events).

## Product neutrality

Cover codes (`OWN_DAMAGE`, `FIRE`, `ACCIDENTAL_DAMAGE`, …) are configuration data. The engine does not branch on LOB or product code for core eligibility math.
