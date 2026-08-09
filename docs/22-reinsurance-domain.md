# 22 — Reinsurance Domain

## Purpose

Phase 9 introduces a **generic, configuration-driven Reinsurance Configuration + Allocation** domain. The same engine supports Motor, Property, Commercial Drone, and future GI products — without product-specific reinsurance code.

## Hierarchy

```text
Reinsurance Program
  └── Treaty
        └── Treaty Version (config_status lifecycle)
              ├── Sections / Layers (XOL foundation)
              └── Participants (company / reinsurer / broker shares)
```

Facultative placements are modeled as treaties of type `FACULTATIVE` with policy/product applicability and explicit participant shares (not forced into proportional treaty semantics where inappropriate).

## Treaty types

| Type | Semantics |
|------|-----------|
| `QUOTA_SHARE` | Proportional % retention / cession |
| `SURPLUS` | Retention amount + capacity lines |
| `EXCESS_OF_LOSS` | Attachment + layer limit (no event aggregation yet) |
| `FACULTATIVE` | Risk/policy-specific participant shares |

## Programs

Programs group treaties by underwriting year, currency, effective window, and priority. Multiple programs per tenant are supported.

## Masters

- **Reinsurers** — code, name, legal name, country, contact metadata (no credentials)
- **Brokers** — code, name, status (CRM deferred)

## Participants

Treaty versions list participants with decimal `shareRate` strings. Shares must sum to `1.0` for proportional / facultative placements.

## Allocation results

Per policy version + risk + treaty version:

- Gross SI / Gross premium (from policy — not re-rated)
- Explicit retention SI / premium
- Explicit ceded SI / premium
- Participant components
- Snapshot + calculation trace

## Transactions

`ALLOCATION | REALLOCATION | REVERSAL | ADJUSTMENT` — foundation hooks. Historical allocations are never overwritten.

## Out of scope

Claims, payments, accounting/GL, settlement, commission, full FX, catastrophe modeling.
