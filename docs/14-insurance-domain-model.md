# InsuraNex — Insurance Domain Model (Phase 5)

**Status:** Phase 5  
**Last Updated:** 2026-08-09  
**Related:** [01-domain-model.md](./01-domain-model.md), [02-configuration-engine.md](./02-configuration-engine.md), [04-product-factory.md](./04-product-factory.md)

---

## 1. Purpose

Phase 5 delivers the **configuration-only** GI foundation:

LOB → Product → Sub-Class → Cover assignment → Risk → Field assignment

No quote, policy, premium calculation, or claims engines are included.

A new product (for example **Commercial Drone Insurance**) is created entirely through Admin Studio / APIs — never via `DronePage.tsx` or `if (product === 'DRONE')`.

---

## 2. Hierarchy

```mermaid
flowchart TB
  LOB[LOB]
  Product[Product]
  SubClass[Sub-Class]
  Cover[Cover master]
  Assign[Cover assignment]
  RiskType[Risk type]
  ProdRisk[Product risk]
  Field[Field library]
  FieldAsn[Field assignment]
  ConfigItem[configuration_items PRODUCT]
  ConfigVer[configuration_versions]

  LOB --> Product
  Product --> SubClass
  Product --> Assign
  SubClass --> Assign
  Cover --> Assign
  Product --> ProdRisk
  RiskType --> ProdRisk
  Product --> FieldAsn
  RiskType --> FieldAsn
  Field --> FieldAsn
  Product --> ConfigItem
  ConfigItem --> ConfigVer
```

### Sub-Class relationship

**Product 1:N Sub-Class.** Documented choice for Phase 5.

Cover assignments attach to a product and optionally a sub-class (`sub_class_id` null = product-level).

---

## 3. Ownership

| Entity | Ownership |
|--------|-----------|
| Platform covers / risk types / templates | `tenant_id = NULL` |
| Tenant LOBs, products, subclasses, assignments | Tenant JWT `tenantId` |
| Canonical fields | Existing Field Library (`configuration_items` FIELD) |

Platform covers are readable by all tenants; tenants may add their own covers. Assignments are always tenant-scoped.

---

## 4. Business status vs configuration lifecycle

| Concern | Where | Values |
|---------|-------|--------|
| **Business status** | `insurance_products.business_status` | `DRAFT`, `ACTIVE`, `INACTIVE`, `RETIRED` |
| **Config lifecycle** | `configuration_versions.status` | `DRAFT` → `VALIDATED` → `UAT` → `APPROVED` → `PUBLISHED` → `SUPERSEDED` / `RETIRED` |

Do not mix them. Publishing a configuration version may set business status to `ACTIVE`, but retirement of a version does not automatically delete the product master.

Published versions are **immutable**. Structural edits continue on relational tables; a new draft version captures a snapshot on publish.

---

## 5. Field reuse and override precedence

1. Assignment overrides (`required` / `readOnly` / `visible` when non-null)
2. Field definition defaults from Field Library
3. Engine defaults (`required=false`, `visible=true`)

Canonical identity is the field `code` / `configuration_items.id`. Presentation uses `labelKey` + Experience catalog (en-US / vi-VN / zh-CN / hi-IN).

---

## 6. Covers and extensions

Reusable cover master + assignment:

- `assignment_kind`: `MANDATORY` | `OPTIONAL` | `EXTENSION`
- **EXTENSION** = optional benefit / rider foundation (Roadside Assistance, Maternity, Zero Depreciation, …)

`limit_config` / `limit_overrides` hold sum insured, min/max, deductible, excess, sublimit **foundations only** — no premium engine.

---

## 7. Risk model

Generic risk types (`VEHICLE`, `BUILDING`, `CARGO`, `TRAVELLER`, `PERSON`, `DRONE`) are assigned to products. Fields attach to `RISK_TYPE` or `PRODUCT` targets — never hard-coded LOB UIs.

---

## 8. Templates and versioning

- `insurance_product_templates` stores a `source_snapshot` JSONB for clone.
- Clone creates a new tenant product + PRODUCT configuration item + DRAFT version.
- `buildSnapshot()` serializes the relational graph into version `payload` with checksum via `@insuranex/config-engine`.

---

## 9. Pricing / rules stubs

`insurance_products.pricing_config` may contain null placeholders:

`rateBasis`, `tariffReference`, `calculationStrategy`, `surcharge`, `discount`, `tax`, `rounding`

Field assignment `metadata` may hold future `ruleRef` / `pricingParticipation` keys. **No execution in Phase 5.**

---

## 10. APIs

Base path: `/insurance`

| Resource | Methods |
|----------|---------|
| `/lobs` | GET, POST, GET/:id, PATCH/:id |
| `/covers` | GET, POST, PATCH/:id |
| `/risk-types` | GET, POST, PATCH/:id |
| `/products` | GET, POST, PATCH/:id |
| `/products/:id/sub-classes` | POST |
| `/products/:id/cover-assignments` | POST |
| `/products/:id/risks` | POST |
| `/products/:id/field-assignments` | POST |
| `/products/:id/versions` | GET, POST |
| `/products/:id/versions/:versionId/transition` | POST `{ toStatus }` |
| `/templates` | GET, POST |
| `/templates/:id/clone` | POST |

Tenant isolation: JWT only. Cross-tenant → 404.

---

## 11. RBAC

Permissions: `INSURANCE_LOB:*`, `INSURANCE_PRODUCT:*` (incl. VALIDATE/SUBMIT/APPROVE/PUBLISH/RETIRE), `INSURANCE_COVER:*`, `INSURANCE_RISK:*`, `INSURANCE_TEMPLATE:VIEW|CREATE|CLONE`.

---

## 12. Localization and currency

All display names use `nameKey` / `descriptionKey` + platform translation catalog. Product `supported_currencies` / `supported_locales` are configuration arrays; presentation uses Experience Engine formatters.

---

## 13. Seed demonstration

| Tenant | Notable product |
|--------|-----------------|
| `dev` (A) | Private Car + **Commercial Drone Insurance** |
| `devb` (B) | Shared LOB shells **without** drone product |

Proves config-only new product + tenant isolation.

---

## 14. Out of scope

Quote, Policy, Endorsement, Renewal, Claims, Payments, full premium/rating engines, rule execution, Phase 6.
