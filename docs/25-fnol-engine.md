# 25 — FNOL Engine

## What is FNOL?

**First Notice of Loss** — the intake path before / into claim registration. Fields are driven by policy + risk + cover configuration, not hard-coded product pages.

## Wizard (Studio)

1. Policy  
2. Loss details (date/time, location, type, description, contact)  
3. Affected risk  
4. Cover  
5. Claim amount (estimated loss)  
6. Documents (optional)  
7. Review  
8. Submit  

Routes: `/claims/new` → `POST /claims/fnol`.

## Server flow

```text
Idempotency lookup (tenant + fnol_key)
  → Load policy (tenant-scoped)
  → Resolve policy version for loss date
  → Validate risks / covers exist & selected
  → verifyCoverage (coverage-engine)
  → Allocate claim number (tenant sequence)
  → Persist claim + risks + covers + snapshot + trace
  → Initial reserve + reserve transaction
  → Events: FNOL_RECEIVED, CLAIM_REGISTERED, COVERAGE_VERIFIED
  → Optional reinsurance_allocation link (read-only historical)
  → Audit
```

## Idempotency

Unique `(tenant_id, fnol_key)`.

Key resolution (`buildFnolKey`):

1. Client `idempotencyKey` if provided  
2. Else `policyId:lossDate:lossType:estimatedLoss`

On unique-violation race, return the existing claim. Retries must not create duplicates.

## Claim numbering

Configurable per tenant via `claim_number_sequences`:

- prefix (default `CLM`)
- year
- sequence + padding

Example: `CLM-2026-000001`. Uniqueness guaranteed within tenant via sequence + unique claim number constraints.

## Documents

Uses Phase 7 `DocumentStorage` / `LocalDevelopmentStorage`. Claim rows store metadata only (`storageKey`, type, checksum, uploader). No large binaries in PostgreSQL.

## Concurrency

Claim master carries `version_number`. Reserve updates and status mutations require expected version; mismatch → `CLAIM_VERSION_CHANGED` (HTTP 409).

## AI readiness

Advisory extension points only (`claimAiExtensionPoint`). AI must not approve, reject, change reserve, decide coverage, or pay.
