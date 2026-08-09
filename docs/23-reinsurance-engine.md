# 23 — Reinsurance Engine

## Package

`@insuranex/reinsurance-engine` owns pure allocation math and selection:

- Quota share / surplus / XOL foundation / facultative
- Participant share validation
- Treaty eligibility + priority selection
- Historical treaty version selection by effective date
- Allocation keys + execution keys
- Money arithmetic via `@insuranex/rating-engine` (`moneyMulRate` — no IEEE floats)

Nest controllers orchestrate persistence only.

## Treaty selection

```text
Policy / Risk inputs
  → Eligible programs/treaties (LOB, product, cover, SI, effective date)
  → Sort by priority (ascending), then treaty code
  → Single winner
  → CONFIGURATION_CONFLICT if same priority ties
```

Default seeded priorities: Facultative `10` < Surplus `50` < XOL `80` < Quota Share `100`.

## Historical configuration

`selectHistoricalTreatyVersion(versions, asOf)` chooses among `PUBLISHED`/`SUPERSEDED` versions whose `[effectiveFrom, effectiveTo]` contains the policy/risk date. Later publishes do **not** rewrite past allocations.

Treaty versions reuse `config_status`: DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED → SUPERSEDED/RETIRED. Published payloads are immutable.

## Policy / endorsement integration

- After Phase 7 issuance → allocate for policy version 1
- After Phase 8 transaction execute → allocate for the new policy version
- Prior allocations remain (new rows; old status retained)

Cancellation / reinstatement create foundation hooks for future `REVERSAL` / `REALLOCATION` transactions (no settlement).

## Idempotency & concurrency

- `execution_key = policyId:policyVersionId:configFingerprint` unique per tenant
- `allocation_key = policyVersionId:riskId:treatyVersionId:cover` unique per tenant
- Duplicate calculate returns existing authoritative allocations

## Currency & FX

Allocations use the **policy currency**. FX table `reinsurance_fx_references` is an extension stub — no live FX APIs or silent conversion.

## AI readiness

`reinsuranceAiExtensionPoint` exists for explanation / recommendation only. AI must never select treaties, change shares, or execute allocations without deterministic rules + authorization.

## APIs

```text
/reinsurance/programs|treaties|reinsurers|brokers
/reinsurance/treaties/:id/versions/:versionId/{validate|submit|approve|publish}
/policies/:id/reinsurance
/policies/:id/reinsurance/calculate
/policies/:id/reinsurance/allocations/:allocationId
```

## Seed demos

| Demo | Treaty | Expectation |
|------|--------|-------------|
| Motor QS | 40% / 60% | Retention / ceded SI & premium |
| Property Surplus | Retention 1M, 5 lines | SI 3.5M → retain 1M, cede 2.5M |
| Property XOL | 2M xs 1M | Layer exposure foundation |
| Drone Fac | 50/30/20 | Company / A / B components |
