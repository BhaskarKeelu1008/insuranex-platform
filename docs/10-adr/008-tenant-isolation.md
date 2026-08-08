# ADR-008: Tenant Isolation Strategy

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 2

## Context

InsuraNex is multi-tenant. Every tenant-owned row must be isolated. Phase 0 left open whether to use application-level `tenant_id` filters, PostgreSQL Row Level Security (RLS), or both.

Constraints:

- Drizzle ORM + `node-postgres` connection pooling
- NestJS request pipeline and future `worker` jobs
- Reporting / complex SQL later
- Never trust client-supplied `tenantId` as proof of access

## Options

### Option A — Application-level `tenant_id` filtering

Enforce tenancy in repositories/services (and typed helpers). JWT/session binds tenant; queries always include `tenant_id`.

Pros: Clear in code/tests; works with pooled connections without session GUC setup; simple for workers (pass tenant explicitly); Drizzle-friendly.  
Cons: A missing filter is a vulnerability; relies on engineering discipline + reviews/tests.

### Option B — PostgreSQL RLS only

Enable RLS policies; set `SET LOCAL app.current_tenant_id` per transaction.

Pros: DB enforces isolation even on raw SQL mistakes.  
Cons: Pooling/session-variable discipline is easy to get wrong; awkward with Drizzle transactions; workers/reporting need careful session setup; higher operational complexity early.

### Option C — Hybrid

Application-level isolation as primary; RLS as defense-in-depth later.

Pros: Safe DX now; stronger DB guarantee when ready.  
Cons: Two layers to maintain when RLS lands.

## Decision

**Phase 2 adopts Option C with Option A implemented now:**

1. Mandatory `tenant_id` on tenant-owned tables.
2. Tenant context derived from authenticated identity (JWT), never from client body/headers as authority.
3. Tenant-scoped repository APIs (`findById(tenantId, id)`).
4. Integration tests for cross-tenant denial.
5. **PostgreSQL RLS deferred** to security hardening (roadmap Phase 16) unless a concrete gap appears earlier.

## Consequences

- All Phase 2+ modules must use tenant-aware data access patterns.
- Connection pool remains standard; no per-request `SET LOCAL` yet.
- Future RLS ADR will supersede the “deferred” part without changing the application rule: never trust client tenant IDs.

## Alternatives Rejected for Phase 2

- RLS-only from day one — too much operational risk with Drizzle + pooling + workers.
- Shared tables without `tenant_id` — incompatible with SaaS isolation.
