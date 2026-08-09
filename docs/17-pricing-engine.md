# 17 — Pricing Engine (Rating Foundation)

## Purpose

Phase 6 delivers a **pluggable premium calculation foundation** (not a full actuarial engine).

Implementation lives in `@insuranex/rating-engine` (pricing APIs exported; docs alias “pricing engine”).

## Strategy pipeline

```text
Base Rate
  → Cover premiums
  → Discount
  → Surcharge
  → Tax
  → Fee
  → Rounding
  → Total payable
```

Default strategy: `BASE_RATE_V1`.

## Configuration

Product `pricing_config` JSONB (pinned into quote snapshot):

```json
{
  "strategy": "BASE_RATE_V1",
  "baseRate": "0.012",
  "coverRates": { "FLOOD": "0.0015" },
  "discountRate": "0.05",
  "surchargeRate": "0",
  "taxRate": "0.1",
  "feeAmount": "50",
  "sumInsuredField": "risk.sumInsured",
  "roundingMode": "HALF_UP",
  "currencyScale": 2
}
```

## Money handling

| Concern | Decision |
|---------|----------|
| Representation | Decimal strings + `numeric(20,6)` in DB |
| Arithmetic | BigInt **minor units** (no IEEE-754 money math) |
| Scale | Per currency (VND/JPY/KRW = 0; default = 2) or override |
| Rounding | `HALF_UP` (also `FLOOR` / `CEIL`) |
| Presentation | Experience Engine `formatCurrency` |

## Premium components

Persisted in `quote_premium_components`:

`BASE` · `COVER` · `DISCOUNT` · `SURCHARGE` · `TAX` · `FEE` · `TOTAL`

UI premium summary is driven by these rows + localized `nameKey`s.

## Calculation trace

Stored on `quote_versions.calculation_trace`:

```json
{
  "strategy": "BASE_RATE_V1",
  "currencyCode": "USD",
  "scale": 2,
  "roundingMode": "HALF_UP",
  "steps": [
    { "step": "BASE", "input": { "sumInsured": "1000000", "baseRate": "0.012" }, "output": { "basePremium": "12000.00" } }
  ]
}
```

Used for audit, debugging, customer explanation, and future AI assistance (advisory only).

## Future

Tariff tables, rating worksheets, and alternate strategies plug into the same `calculatePremium` contract without changing the Quote Engine orchestration.
