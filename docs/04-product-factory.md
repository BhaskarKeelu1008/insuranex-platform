# InsuraNex — Product Factory

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**Primary UI:** InsuraNex Studio (`apps/admin-web`)  
**Engines:** `product-engine`, `form-engine`, `rule-engine`, `rating-engine`, `workflow-engine`, `document-engine`, plus Simulator & Test Center  
**Related:** [01-domain-model.md](./01-domain-model.md), [02-configuration-engine.md](./02-configuration-engine.md), [05-ai-agent-architecture.md](./05-ai-agent-architecture.md)

---

## 1. Purpose

The Product Factory is the core differentiator of InsuraNex:

> Bring an existing insurance product specification → AI understands it → reuse existing configuration → create missing configuration → test → UAT → approve → publish with minimum development effort.

It is a **guided, configuration-only** pathway. It must not spawn LOB-specific applications.

---

## 2. Responsibilities

| In scope | Out of scope |
|----------|--------------|
| Product creation journeys (blank/template/clone/AI import) | Hard-coded Motor/Property UIs |
| Binding covers, risks, fields, forms, rules, rating, tax, workflow, documents | Authoritative AI pricing |
| Lifecycle & status UX | Production transaction mutation during simulate/test |
| Orchestrating simulator & test center | Deploying secrets |
| Impact analysis entry points | Bypassing maker-checker publish gates |

---

## 3. Product Creation Flow

```
Create Product
  → Select LOB
  → Select Class / Sub-Class
  → Choose source:
        Blank | Template | Existing Product (clone) | AI Import
  → Configure Covers
  → Configure Risks
  → Select reusable fields
  → Add custom (tenant) fields if needed
  → Configure forms
  → Configure rules
  → Configure rating
  → Configure tax
  → Configure workflow
  → Configure approval
  → Configure documents
  → Simulate
  → Generate tests
  → Run tests
  → Impact analysis
  → UAT
  → Maker-checker approval
  → Publish
```

Each step writes **draft configuration versions** owned by the respective engines and linked on the Product Version dependency graph.

---

## 4. Product Status Model

UI must clearly show status on Product / Product Version:

| Status | Meaning |
|--------|---------|
| `DRAFT` | Editable configuration |
| `VALIDATION` | Structural/dependency validation running or failed/passed |
| `SIMULATION` | Sandbox simulation authorized / in progress |
| `TESTING` | Automated Test Center execution |
| `UAT` | Deployed or flagged for UAT acceptance |
| `APPROVAL` | Awaiting maker-checker |
| `PUBLISHED` | Live for environment effective dating |
| `SUPERSEDED` | Replaced by newer published version |
| `RETIRED` | No longer offered for new business (servicing rules TBD per product) |

Transitions are enforced by `config-engine` + authorization + optional workflow.

---

## 5. Creation Modes

### 5.1 Blank

Start from LOB/Class defaults (suggested field groups only).

### 5.2 Template

Clone platform or tenant template product version into a new draft (new IDs, same structure).

### 5.3 Existing Product (Clone)

Clone a tenant product version; preserve lineage (`clonedFromVersionId`) for impact/analysis.

### 5.4 AI Import

See §9 and [05-ai-agent-architecture.md](./05-ai-agent-architecture.md).

**Never auto-publish.**

---

## 6. Component Boundaries

```
┌─────────────────────────────────────────────┐
│ Product Factory Orchestrator (API module)   │
│ - journey state, checklists, status gates   │
└───────────────┬─────────────────────────────┘
                │
    ┌───────────┼───────────┬────────────┬────────────┐
    ▼           ▼           ▼            ▼            ▼
product-   form-engine  rule-engine  rating-     workflow-
engine                                engine      engine
    │           │           │            │            │
    └───────────┴───────────┴────────────┴────────────┘
                          │
                   config-engine
                   (versions, deps, deploy)
```

Studio UI is generic: metadata-driven editors + factory wizard. No per-LOB pages.

---

## 7. Covers, Risks, Fields

1. Select covers from library or define product-specific covers (still using canonical cover fields).
2. Bind risk types (Vehicle, Building, Cargo, …) with field groups from the **Field Library**.
3. Prefer reusable codes (`coverage.sumInsured`, `vehicle.make`).
4. Tenant custom fields use explicit namespace (`tenant.{code}`) and remain configuration, not code deploys.

---

## 8. Simulator

Sandbox only. Inputs: Product Version, Risk, Customer, Coverage, Values.

Pipeline:

```
Eligibility → Rules → Rating → Tax → Approval preview → Document generation preview
```

Outputs:

- Decision + explanations from **deterministic engines**
- Premium calculation trace
- Rule hit list
- Required approvals (not executed against production queues unless explicitly “submit UAT case”)

**Must not** modify production transactions.

---

## 9. Automated Test Center

Generate cases from fields, validations, rules, rating, workflow:

- Positive
- Negative
- Boundary
- Regression

Capabilities:

- Run all / run suite
- Persist results against product version
- Optionally **block publish** when mandatory tests fail

AI may draft tests; activation of “mandatory gate” is human-configured.

---

## 10. Product Import AI

Supported inputs: PDF, DOCX, Excel, CSV, API specification.

Flow:

```
Upload
  → Extract
  → Identify concepts
  → Map to canonical fields (confidence scores)
  → Identify rules / rating / covers / workflow
  → Generate configuration draft
  → Show confidence
  → Human review & edit
  → Save DRAFT
```

Guardrails:

- No auto-publish
- Low-confidence mappings require explicit confirm
- Reuse existing field/cover/rule definitions when match ≥ threshold **and** human confirms
- Full audit of import session and accepted mappings

---

## 11. Impact Analysis

Given a proposed change (field, rule, rate, cover):

- Traverse dependency graph
- List affected products/versions, forms, tests, in-flight UAT packages
- Highlight breaking changes (removed required fields, rating formula changes)
- Does not auto-remediate

---

## 12. Security

| Action | AuthZ |
|--------|-------|
| Create/edit draft | `product.draft.write` (illustrative) |
| Run simulator | `product.simulate` |
| Run tests | `product.test.run` |
| Submit approval | `product.approve.submit` |
| Checker approve | `product.approve.decide` |
| Publish | `product.version.publish` (+ PROD deploy permission if promoting) |
| AI import | `product.import.ai` + tool permissions |

All actions tenant-scoped and audited.

---

## 13. Data Ownership

| Artifact | Owner |
|----------|-------|
| Product Factory journey / checklist state | Product Factory API module |
| Product / version / cover / risk bindings | `product-engine` |
| Forms/fields | `form-engine` + field library |
| Rules/rating/workflow/documents | respective engines |
| Simulation runs | Simulator store (non-production txn schema or flagged sandbox) |
| Test definitions & results | Test Center store |
| Import sessions | AI import module + audit |

---

## 14. API Contracts (High Level)

| Endpoint area | Intent |
|---------------|--------|
| `POST /product-factory/products` | Start create journey |
| `GET /product-factory/products/{id}/checklist` | Step completion |
| `POST /product-factory/products/{id}/clone` | Clone |
| `POST /product-factory/import/sessions` | Start AI import |
| `POST /product-factory/import/sessions/{id}/accept` | Accept draft mappings |
| `POST /simulator/runs` | Execute simulation |
| `POST /test-center/suites/generate` | Generate tests |
| `POST /test-center/suites/{id}/run` | Run tests |
| `POST /impact-analysis/queries` | Analyze change impact |
| `POST /products/{id}/versions/{vid}/transition` | Status transition |

---

## 15. Definition of Done (Factory Feature Slice)

A factory capability is done only when:

- Backend + Studio UI
- Migrations
- Validation + authz + tenant isolation
- Audit
- Tests (unit/integration; E2E for critical publish path)
- Docs updated

(Per master Definition of Done.)
