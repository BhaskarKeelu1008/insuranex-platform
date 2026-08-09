# 16 — Business Rule Engine

## Purpose

Phase 6 delivers a **sandboxed, deterministic** business rule foundation consumed by the Quote Engine.

Package: `@insuranex/rule-engine`

## Model

Stored in `business_rules`:

- `code`, `nameKey`, `descriptionKey`
- `scope` (default `QUOTE`)
- optional `productCode` / `lobCode`
- `priority` (lower runs first)
- `conditions[]`, `actions[]` (JSONB)
- `status`, effective dates

## Conditions (safe operators only)

`eq` `neq` `gt` `gte` `lt` `lte` `in` `notIn` `exists` `between`

Field paths are read from a flat/nested context object (e.g. `vehicle.age`, `sumInsured`).

**No** arbitrary JavaScript. **No** arbitrary SQL.

## Actions

| Action | Effect |
|--------|--------|
| `REJECT` | Quote → DECLINED |
| `REFER` | Quote → REFERRED |
| `REQUIRE_APPROVAL` | Quote → APPROVAL_PENDING |
| `SET_VALUE` | Writes into result `setValues` |
| `ADD_MESSAGE` | Localized message via `messageKey` |
| `SELECT_TARIFF` | Supplies `tariffCode` to pricing |

## Execution result

```json
{
  "outcome": "REFER",
  "fired": [{ "ruleCode": "MOTOR_HIGH_AGE", "outcome": "REFER", "messages": [...] }],
  "messages": [{ "messageKey": "rule.motor_high_age.message", "ruleCode": "MOTOR_HIGH_AGE" }],
  "setValues": {},
  "tariffCode": null
}
```

Outcomes are ranked: `REJECT` > `REFER` > `REQUIRE_APPROVAL` > … > `PASS`.

## Seeded examples

- `MOTOR_HIGH_AGE` — `vehicle.age > 15` → `REFER`
- `HIGH_SUM_INSURED_APPROVAL` — `sumInsured > 5000000` → `REQUIRE_APPROVAL`

## Integration

Quote calculate builds a context from field values (including derived `vehicle.age` from manufacture year), evaluates pinned rules from the quote config snapshot, and maps outcome → quote status.
