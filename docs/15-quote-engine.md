# 15 — Quote Engine

## Purpose

Phase 6 introduces a **generic, configuration-driven Quote Engine**. The same runtime serves Motor, Property, Marine, Travel, PA, Health, Commercial Drone, and future GI products — without product-specific React pages or backend services.

## Runtime flow

```text
Quote Request
  → Load published product version (identity pin)
  → Resolve configuration snapshot (product graph)
  → Resolve risks / fields / covers
  → Validate
  → Evaluate business rules
  → Calculate premium (rating-engine)
  → Persist quote version + calculation trace + rule results
  → Status (RATED | REFERRED | APPROVAL_PENDING | DECLINED)
```

## Snapshot architecture

On create, each quote stores `config_snapshot` containing:

- `productVersionId` (FK pin to `configuration_versions`)
- Full `productSnapshot` (LOB, product, subclasses, covers, risks, field assignments)
- `pricingConfig` used for calculation
- Applicable `rules` definitions
- `currencyCode` + `capturedAt`

Later product publishes **must not** silently change historical quotes. Recalculation uses the pinned snapshot on the quote/version.

## Versioning

- `quotes.current_version_number`
- `quote_versions` rows retain input snapshot, config snapshot, calculation trace, rule result, totals, actor, timestamp
- Edits create a new version (history preserved)

## Status lifecycle (business, not config)

```text
DRAFT → RATED | REFERRED | APPROVAL_PENDING | DECLINED | EXPIRED
RATED → DRAFT | REFERRED | APPROVAL_PENDING | APPROVED | DECLINED | EXPIRED
REFERRED → DRAFT | APPROVAL_PENDING | APPROVED | DECLINED | EXPIRED
APPROVAL_PENDING → APPROVED | DECLINED | DRAFT
APPROVED → CONVERTED | EXPIRED
```

Separate from Configuration Engine `DRAFT→…→PUBLISHED`.

## Dynamic form

Admin Studio `/quotes/:id` renders fields and covers from the pinned product snapshot via `resolveQuoteRuntimeFields`. There is **no** `MotorQuotePage` / `PropertyQuotePage`.

## Multi-risk

`quote_risks` supports N risks per quote version (fleet pattern).

## Money & currency

Canonical amounts are decimal strings (`numeric(20,6)`). Calculation uses integer minor units in `@insuranex/rating-engine`. Presentation uses Experience Engine `formatCurrency`.

## Quote numbers

Per-tenant `quote_number_sequences` (`prefix`, `includeYear`, `padding`) → e.g. `Q-2026-000001`.

## APIs

| Method | Path | Permission |
|--------|------|------------|
| GET | `/quotes` | `QUOTE:VIEW` |
| GET | `/quotes/runtime?productId=` | `QUOTE:VIEW` |
| POST | `/quotes` | `QUOTE:CREATE` |
| GET/PATCH | `/quotes/:id` | VIEW / EDIT |
| POST | `/quotes/:id/validate` | `QUOTE:VALIDATE` |
| POST | `/quotes/:id/calculate` | `QUOTE:CALCULATE` |
| POST | `/quotes/:id/submit` | `QUOTE:SUBMIT` |
| POST | `/quotes/:id/approve` | `QUOTE:APPROVE` |
| POST | `/quotes/:id/decline` | `QUOTE:DECLINE` |
| GET | `/quotes/:id/versions` | `QUOTE:VIEW` |

Tenant comes from JWT only.

## JSONB decisions

| Column | Why JSONB |
|--------|-----------|
| `quotes.config_snapshot` | Immutable pin of product/pricing/rules graph |
| `quote_versions.input_snapshot` | Full input capture for audit/replay |
| `quote_versions.calculation_trace` | Explainable pricing steps |
| `quote_versions.rule_result` | Structured rule execution outcome |
| `quote_risks.field_values` | Sparse risk attribute bag |
| `business_rules.conditions/actions` | Sandboxed rule DSL payloads |

Relational tables hold masters, status, money totals, covers, premium components, approvals.

## AI extension points

`@insuranex/ai-engine` exposes `AiGateway` / `nullAiGateway`. AI is **advisory only** — never authoritative for premium or rules. See package exports.

## Out of scope

Policy issuance, endorsements, claims, payments — **not** implemented in Phase 6.
