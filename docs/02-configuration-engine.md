# InsuraNex — Configuration Engine

**Status:** Phase 3 Implementation  
**Last Updated:** 2026-08-08  
**Package:** `packages/config-engine` + `apps/api` configuration module  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [07-database-architecture.md](./07-database-architecture.md), [03-authorization.md](./03-authorization.md)

---

## 1. Purpose

Generic, tenant-aware, versioned **configuration/metadata engine**. Configuration describes behavior; transactions (later phases) record what happened.

Phase 3 delivers the foundation only — no LOB/Product/Quote/Policy.

---

## 2. Model

| Entity | Role |
|--------|------|
| `configuration_items` | Logical identity (code, type, scope, inheritance parent) |
| `configuration_versions` | Versioned payload + lifecycle status (immutable when published) |
| `configuration_dependencies` | Version → item references (reuse / impact later) |
| `configuration_packages` | Deployable package stub (DEV→UAT→PROD later) |
| `field_definitions` | Field library specialization (1:1 with FIELD items) |
| `field_options` | Static LOV foundation |

### Scope

`PLATFORM | COUNTRY | TENANT | BUSINESS_UNIT | PRODUCT | PRODUCT_VERSION`

Phase 3 rows are **tenant-scoped** (`tenant_id` required). PLATFORM templates can be added later without redesign.

### Component types

Includes `GENERIC`, `FIELD`, `MODULE`, `MENU`, `SCREEN`, `FORM`, … (enums ready for later engines). Only generic + field APIs are implemented now.

---

## 3. Lifecycle

```
DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED → SUPERSEDED | RETIRED
```

Rules:

- Only DRAFT/VALIDATED versions are editable.
- **PUBLISHED cannot be overwritten** — create a new version.
- Publishing supersedes previous PUBLISHED versions of the same item.
- Transitions enforced in `packages/config-engine`.

---

## 4. Versioning

Each item has monotonic `version_number`. Versions store:

- `status`, `effectiveFrom` / `effectiveTo`
- `payload` (controlled JSONB)
- `checksum` (sha256 of stable-serialized payload)
- `createdBy` / `validatedBy` / `approvedBy` / `publishedBy` + timestamps
- `supersedesVersionId`

---

## 5. JSONB governance

**Allowed in JSONB:** version payload, field validation/formatting/translations/metadata, package metadata.

**Must stay relational:** tenant, codes, status, version numbers, FKs, audit identity, technical type enums.

---

## 6. Inheritance foundation

`inherits_from_item_id` + `resolveInheritedValue()` (BASE / OVERRIDE / LOCAL). Full merge resolution deferred to Form/Product phases.

---

## 7. Field library

- `technicalType` (renderer) vs `semanticType` (meaning), e.g. TEXT + PERSON_NAME
- Library tiers: SYSTEM / PLATFORM / TENANT / PRODUCT / CUSTOM
- Options source: STATIC / REFERENCE / DYNAMIC
- Labels + `translations` JSON for future i18n
- CURRENCY technical type + formatting JSON reserved for money engine later

Demo seed path: create via API `example.customer.name` (TEXT / PERSON_NAME).

---

## 8. Authorization

Permissions: `CONFIGURATION:*` (VIEW/CREATE/EDIT/VALIDATE/SUBMIT/APPROVE/PUBLISH/RETIRE), `FIELD:*` (VIEW/CREATE/EDIT). Enforced via Phase 2 engine — no role-name checks.

---

## 9. API

| Method | Path |
|--------|------|
| GET/POST | `/configuration` |
| GET/PATCH | `/configuration/:id` |
| GET/POST | `/configuration/:id/versions` |
| POST | `/configuration/:id/validate` |
| POST | `/configuration/:id/versions/:vid/submit\|approve\|retire` |
| POST | `/configuration/:id/publish` |
| GET/POST | `/fields` |
| GET/PATCH | `/fields/:id` |

---

## 10. Studio

Configuration → Items, Field Library; detail screen with Save Draft / Validate / Version / Submit / Approve / Publish.

---

## 11. AI compatibility

Stable codes, explicit types, checksummed payloads, deterministic validation — AI may only produce **DRAFT**s for human review (Phase 12+).
