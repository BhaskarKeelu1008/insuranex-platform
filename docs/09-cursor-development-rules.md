# InsuraNex — Cursor Development Rules

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**Audience:** Cursor agents and human engineers  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [08-development-roadmap.md](./08-development-roadmap.md)

---

## 1. Mission

Build InsuraNex as an **AI-native, configuration-driven** General Insurance platform — not a collection of LOB-specific apps.

---

## 2. Before Implementing Any Major Module

1. Inspect the repository.
2. Inspect existing architecture docs under `/docs`.
3. Read relevant ADRs in `/docs/10-adr`.
4. Identify dependencies on other packages/phases.
5. Propose an implementation plan.
6. Identify database changes.
7. Identify API changes.
8. Identify UI changes.
9. Identify security implications.
10. Identify tests.
11. **Wait for approval** if the change materially affects architecture.

Do **not** silently redesign the architecture.

---

## 3. Hard Prohibitions

| Do not | Do instead |
|--------|------------|
| Build Motor/Property/Marine-specific apps or pages | Generic Studio + engines driven by config |
| Create `motorSumInsured`-style duplicates without semantic need | Reuse `coverage.sumInsured` |
| Let AI calculate authoritative premium | Call `rating-engine` via tools/services |
| Give AI unrestricted DB access | Explicit tools in `agent-sdk` |
| Use `if (role === "admin")` as access control | `authorization.authorize()` |
| Destructively overwrite PROD config | New versions + deployment packages |
| Mix secrets into config export packages | Secret store + references |
| Introduce libraries without explaining why | Prefer existing stack; ADR if foundational |
| Leave TODO placeholders for core functionality | Implement or explicitly defer with phase note |
| Use mock data as substitute for required backend behavior | Real persistence and engines |
| Skip tenant filters | Mandatory `tenant_id` in queries |
| Start Phase N+1 before Phase N exit criteria | Follow roadmap |
| Commit/push unless user asks | User rules for git |

---

## 4. Architecture Fidelity

- Modular **monolith** first (`apps/api` + packages).
- Respect package boundaries and dependency direction in [00-master-architecture.md](./00-master-architecture.md).
- Configuration vs transactions separation is mandatory.
- Version behavior-changing config; pin versions on transactions.
- Deterministic engines are source of truth for rules, rating, permissions, financials.

---

## 5. Code Standards

- TypeScript **strict** mode
- ESLint + Prettier
- Shared types/schemas in `packages/shared` when used by multiple apps
- Validate at API boundaries
- Prefer small, focused PRs aligned to a single phase slice
- Name permissions as codes, not role strings
- Every new tool: schema + permission + audit metadata

---

## 6. Security Checklist (Per Feature)

- [ ] Authenticated
- [ ] Tenant-scoped
- [ ] Permission-checked
- [ ] Field/record scope considered
- [ ] Approval obligation if sensitive
- [ ] Audited if configuration, authz, financial, publish, or AI tool
- [ ] No secrets in logs or config packages

---

## 7. Testing Expectations

Meaningful features ship with:

- Unit tests for engine logic
- Integration tests for API + DB + authz where applicable
- E2E for critical journeys (publish, bind quote) as those phases land

CI must stay green: lint, typecheck, tests.

---

## 8. Documentation Expectations

Update the relevant `/docs` file when:

- Adding a new engine capability
- Changing lifecycle/status models
- Introducing a new integration boundary
- Making an architecture decision → new/updated ADR

---

## 9. ADR Rules

- Location: `docs/10-adr/`
- Name: `NNN-short-title.md` (monotonic)
- Include: Context, Decision, Consequences, Alternatives considered
- Do not reverse an ADR silently — supersede with a new ADR

---

## 10. Product Factory & AI Specific Rules

- Factory outputs are **drafts** until human + authz + tests/approvals allow publish.
- Import AI always shows confidence and requires human confirm for low-confidence mappings.
- Simulator/Test Center never write production transactions.
- Channel adapters contain transport logic only.

---

## 11. Phase Gate

Current gate: **Phase 0 complete → await explicit instruction for Phase 1.**

When implementing Phase 1+, cite which phase the work belongs to in the plan.

---

## 12. Definition of Done (Enforce)

Backend, frontend (if required), migration, validation, authorization, tenant isolation, audit (if applicable), tests, lint, types, docs — all required. See [08-development-roadmap.md](./08-development-roadmap.md).
