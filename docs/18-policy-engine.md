# 18 — Policy Engine

## Purpose

Phase 7 delivers a **generic Policy Issuance Engine**. The same engine issues Motor, Property, Marine, Travel, PA, Health, Commercial Drone, and future GI products — without product-specific pages or `if product === …` branches.

## Issuance flow

```text
Approved Quote
  → Server-side eligibility
  → Allocate policy number (tenant-safe)
  → Build immutable policy snapshot (from quote snapshot — not live product masters)
  → Create policy + version 1 + parties + risks + covers + premium components
  → Mark quote CONVERTED
  → Generate documents
  → Audit
```

All DB writes for issuance run in a **single PostgreSQL transaction**. Document generation runs after commit (idempotent re-issue returns existing policy).

## Snapshot architecture

`policies.snapshot` / `policy_versions.snapshot` pin:

- Quote identity + version
- Customer/party snapshot
- Product + product version id
- Full quote config snapshot (product graph, pricing, rules)
- Input snapshot, calculation trace, rule result
- Risks, covers, premium components, totals
- Currency + contractual effective dates + issuedAt (UTC)

Later product publishes **must not** change issued policies.

## Number generation

`policy_number_sequences` per tenant: `prefix`, `includeYear`, `channelCode`, `padding` → e.g. `POL-2026-000001`.

Allocated inside the issuance transaction.

## Idempotency

Unique `(tenant_id, issuance_key)` where:

```text
issuance_key = quoteId + ':' + quoteVersionId
```

Retry / double-click returns the existing policy. Unique violation races also resolve to the existing row.

## Concurrency

Number allocation and issuance key uniqueness are enforced in-DB within a transaction. Concurrent issuance for the same quote version yields one policy.

## Status lifecycle (business)

```text
DRAFT → PENDING_ISSUANCE → ISSUED → ACTIVE → EXPIRED
                 ↘ CANCELLED (foundation only — no cancellation processing)
```

Issued Version 1 is immutable. Endorsements (future) create later versions — **not** in Phase 7.

## Eligibility (server-side)

Quote must be `APPROVED`, not expired, with customer, risks, selected/mandatory covers, premium, no pending approvals, and a product version pin.

## Money / currency

Premium components are **copied** from the approved quote — never recalculated from current pricing config. Display uses the policy snapshot currency, not the tenant’s current default currency.

## AI

`policyAiExtensionPoint` is advisory only. AI cannot issue or mutate policy/premium.

## Out of scope

Endorsements, renewals, cancellations processing, claims, payments, reinsurance.
