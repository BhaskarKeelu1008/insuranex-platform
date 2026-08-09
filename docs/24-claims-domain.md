# 24 — Claims Domain

## Purpose

Phase 10 delivers a **generic GI Claims + FNOL** domain. One Claims Engine serves Motor, Property, Marine, Travel, PA, Health, Commercial Drone, and future LOBs — without product-specific claim pages or `if product === "…"` branches in UI.

```text
Product → Quote → Policy → Servicing → Reinsurance → Claims (FNOL)
```

## Lifecycle (controlled)

| Status | Meaning |
|--------|---------|
| `FNOL` | First notice captured |
| `REGISTERED` | Claim number allocated; snapshot pinned |
| `UNDER_REVIEW` | Assessment / coverage in progress |
| `REFERRED` | Rule or handler referral |
| `APPROVED` | Coverage / review decision approved (not payment) |
| `REJECTED` | Declined |
| `SETTLEMENT_PENDING` | Foundation only — no payment engine |
| `CLOSED` | Terminal |

Claim status must never be mixed with policy status. Invalid transitions throw.

## Entities (PostgreSQL + Drizzle)

| Table | Role |
|-------|------|
| `claim_number_sequences` | Tenant-safe `CLM-YYYY-######` sequences |
| `claims` | Master + snapshot/trace JSONB + optimistic `version_number` |
| `claim_risks` | Affected policy risks (1..N) |
| `claim_covers` | Affected covers + limit/deductible/eligible foundation |
| `claim_events` | Append-only timeline |
| `claim_notes` | Notes (`INTERNAL` visibility foundation) |
| `claim_documents` | Metadata; binaries via DocumentStorage |
| `claim_reserves` | Current reserve |
| `claim_reserve_transactions` | Reserve history (never overwrite) |
| `claim_assignments` | Handler assignment foundation |
| `claim_assessments` | Assessment abstraction |
| `claim_approvals` | Approve / reject foundation |

Reuses: `customers`, `policies`, `policy_versions`, `policy_risks`, `policy_covers`, `reinsurance_allocations`.

## Snapshot (mandatory)

At registration the claim pins:

- policy version id + product version
- policy snapshot (dates, currency, insured)
- affected risks / covers + coverage configuration
- coverage verification result + calculation trace
- optional linked reinsurance allocation id (cession foundation only)

Later product/config changes must not rewrite historical claim interpretation.

## Packages

- `@insuranex/claim-engine` — numbering, FNOL key, status transitions, concurrency, reserve money math, AI/RI extension stubs
- `@insuranex/coverage-engine` — eligibility, limits, deductibles, rule reuse, trace

Business orchestration: Nest `ClaimsService` (not controllers).

## RBAC

Permissions use resource `CLAIM` (never role-name checks):

`VIEW`, `CREATE`, `EDIT`, `VALIDATE`, `REFER`, `APPROVE`, `REJECT`, `ASSIGN`, `RESERVE_VIEW`, `RESERVE_EDIT`, `DOCUMENT_VIEW`, `DOCUMENT_UPLOAD`.

## Multi-tenancy

All queries filter by principal `tenantId`. Policy, risk, and cover lookups are tenant-scoped. Client-supplied `tenantId` is ignored.

## Audit

FNOL/claim create/update, coverage verify, refer/approve/reject, assign, reserve create/update, document upload, status change.

## Out of scope (Phase 10 stop)

Final payment, payment gateway, accounting/GL, full settlement, reinsurance settlement, commission, full fraud engine, surveyor portal, customer portal, WhatsApp, autonomous AI decisions.
