# InsuraNex — Canonical Domain Model

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [04-product-factory.md](./04-product-factory.md)

---

## 1. Purpose

Define a **reusable, extensible canonical domain model** for General Insurance on InsuraNex.

Goals:

- One model across LOBs (Motor, Property, Marine, Engineering, Travel, Liability, …)
- Extension via field library and product configuration — not forked codebases
- Clear separation between **configuration entities** and **transaction entities**
- Support historical reproducibility via version pinning

---

## 2. Modeling Principles

1. **Universal concepts first** — Party, Location, Document, Payment apply everywhere.
2. **GI structure is hierarchical** — LOB → Class → Sub-Class → Product → Cover → Risk.
3. **Semantics live in the field library** — `coverage.sumInsured` is shared; do not invent `motorSumInsured` unless semantics differ.
4. **LOB specifics are extensions** — Vehicle, Building, Cargo are typed risk subjects / field groups, not separate product engines.
5. **Transactions pin configuration versions** — Quote/Policy store the version IDs used at decision time.
6. **Extensibility without schema explosion** — Controlled JSONB for dynamic attributes; core relational columns for identity, tenancy, status, money, dates, FKs.

---

## 3. Universal Concepts

### 3.1 Party

A party is any person or organization the platform interacts with.

| Attribute (conceptual) | Notes |
|------------------------|-------|
| `partyId` | Stable ID |
| `partyType` | PERSON \| ORGANIZATION |
| `legalName` / names | Localized where needed |
| `identifiers` | Tax ID, registration, etc. |
| `contacts` | Email, phone, WhatsApp |
| `addresses` | Linked locations |
| `tenantId` | Isolation |

**Specializations (roles a party may play):**

| Role | Description |
|------|-------------|
| Customer | Insured / prospect |
| User | Platform login identity (may map to a party) |
| Intermediary | Agent, broker, bancassurance partner |
| Insurer entity | Tenant org / legal entity |
| Beneficiary | Payee / benefit recipient |
| Claimant | Claims context |

A single party may hold multiple roles over time.

### 3.2 Customer

Party in the customer role for quoting/policy servicing.

Key fields (via field library): `customer.fullName`, `customer.dateOfBirth`, KYC attributes, segment, risk profile references.

### 3.3 User

Authenticated identity: credentials, MFA, status, tenant memberships, role assignments, teams, temporary access, delegations.

Users are **not** interchangeable with customers; linkage is explicit when needed.

### 3.4 Intermediary

Distribution partner with commission eligibility, portfolio scope, and data-scope constraints for authorization.

### 3.5 Location

Address / geo / risk location. Reused by property risks, parties, branches.

### 3.6 Document

Logical document instance: type, template version, generated artifact URI, related entity (quote/policy/claim), locale, checksum.

### 3.7 Payment

Premium collection / refund / commission settlement references. Financial source of truth remains in payment module; AI never invents balances.

---

## 4. GI Configuration Hierarchy

```
LOB
 └── Class
      └── Sub-Class
           └── Product
                └── Product Version (effective-dated)
                     ├── Covers
                     ├── Risks (risk types / subjects)
                     ├── Field selections & extensions
                     ├── Form Version bindings
                     ├── Rule Version bindings
                     ├── Rating Version bindings
                     ├── Tax / fee config
                     ├── Workflow Version bindings
                     └── Document Version bindings
```

### 4.1 LOB (Line of Business)

Examples: Motor, Property, Marine, Engineering, Travel, Liability.

Owns high-level classification and default field groups — **not** separate applications.

### 4.2 Class / Sub-Class

Industry taxonomy under a LOB (e.g., Motor → Private Car → Comprehensive).

### 4.3 Product

Marketable product definition owned by a tenant (or platform template). Status and factory lifecycle live at product / product-version level.

### 4.4 Product Version

Immutable (once published) snapshot of product behavior for an effective period.

Status examples:

`DRAFT` → `VALIDATION` → `SIMULATION` → `TESTING` → `UAT` → `APPROVAL` → `PUBLISHED` → `SUPERSEDED` | `RETIRED`

### 4.5 Cover

Coverage component (e.g., Own Damage, Third Party Liability, Fire, Cargo All Risks).

Attributes via field library: `coverage.sumInsured`, `coverage.deductible`, `coverage.limit`, exclusions, optional/mandatory flags.

### 4.6 Risk

Insurable risk subject type and instance shape (Vehicle, Building, Cargo, Voyage, Person for PA/Travel).

Risk **configuration** defines which fields and covers apply. Risk **instances** appear on quotes/policies as dynamic data validated by form/rule engines.

---

## 5. Transaction Concepts

### 5.1 Quote

Offer to insure under a specific **product version**.

Contains: parties, risks, selected covers, ratings inputs, rule outcomes, premium breakdown, tax, validity, status.

Pins: `productVersionId`, `ratingVersionId`, rule set versions, form version used for capture.

### 5.2 Policy

Bound contract resulting from accepted quote (or migration). Append-only history via endorsements/renewals.

Pins same configuration versions as binding moment (or explicitly re-rated versions for renewals).

### 5.3 Endorsement

Mid-term change: risk update, cover change, cancellation, etc. Runs through rules/rating/workflow as configured for the endorsement type.

### 5.4 Renewal

New term based on expiring policy; may re-evaluate rating/rules under current or locked versions per product policy.

### 5.5 Claim

Notification and handling of loss. Phase 10+ focus; model reserved with party, policy, cover, reserve, payment links.

### 5.6 Premium / Tax / Deductible / Limit / Exclusion / Commission / Currency / Policy Term

First-class **concepts** exposed through field library and rating/tax engines — not LOB-specific code paths.

---

## 6. Field Library (Semantic Concepts)

Each field definition includes:

| Property | Purpose |
|----------|---------|
| `code` | Stable semantic key (`vehicle.make`) |
| `semanticType` | Domain meaning |
| `technicalType` | string, number, date, boolean, money, enum, reference, json |
| `label` + translations | Localization |
| `required` / validation | Constraints |
| `visibility` | UI/engine visibility rules |
| `permissions` | Field-level authz metadata |
| `lov` / reference | Lookups |
| `formatting` | Display/input |
| `metadata` | Extensibility |
| `scope` | UNIVERSAL \| GI_COMMON \| LOB \| PRODUCT \| TENANT_CUSTOM |

### 6.1 Universal examples

- `customer.fullName`
- `customer.dateOfBirth`
- `policy.startDate`
- `policy.endDate`
- `policy.term`
- `policy.currency`

### 6.2 GI common examples

- `coverage.sumInsured`
- `coverage.deductible`
- `coverage.limit`
- `premium.amount`
- `tax.amount`

### 6.3 Motor examples (extensions, not separate engines)

- `vehicle.make`, `vehicle.model`, `vehicle.registrationNumber`
- `vehicle.manufacturingYear`, `vehicle.value`
- `driver.age`, `ncd.percent`

### 6.4 Property examples

- `property.type`, `property.occupancy`, `property.construction`, `property.area`

### 6.5 Marine examples

- `cargo.description`, `voyage.origin`, `voyage.destination`, `voyage.departureDate`

**Anti-pattern:** `motorSumInsured`, `propertySumInsured`, `marineSumInsured` unless a genuine semantic difference is documented in an ADR.

---

## 7. LOB Extension Pattern

LOB-specific concepts are modeled as:

1. **Field groups** in the field library (scoped to LOB)
2. **Risk subject types** bound to Class/Sub-Class/Product
3. **Optional reference entities** when relational integrity is required (e.g., vehicle registry cache) — still consumed via generic engines

```
Product Version
  → Risk Type: VEHICLE
       → Field Group: motor.vehicle
       → Field Group: motor.driver
  → Covers: OD, TPL, …
  → Forms / Rules / Rating bound to these field codes
```

No `MotorModule` that bypasses product/rule/rating engines.

---

## 8. Entity Ownership & Boundaries

| Entity family | Config or Txn | Owning concern |
|---------------|---------------|----------------|
| LOB/Class/SubClass/Product/Version/Cover/RiskType | Config | `product-engine` |
| Field / Form / Module / Menu | Config | `config-engine` / `form-engine` |
| Rule / Rating / Workflow / Document templates | Config | respective engines |
| Party / Customer / Intermediary | Master + Txn refs | Identity/CRM module |
| Quote / Policy / Endorsement / Renewal / Claim | Transaction | Policy/claims modules |
| AuditEvent | Audit | Audit module |
| Conversation / Message | Channel txn | `conversation-engine` |

---

## 9. Identifiers & Version Pinning

Recommended ID strategy (finalized in Phase 1):

- UUID (or ULID) primary keys
- Human-readable `code` unique per tenant (or platform) for config entities
- Transactions store:
  - `tenantId`
  - `productId` + `productVersionId`
  - optional map `configSnapshotRefs` for form/rule/rating/workflow/document versions
  - optional frozen **calculation trace** and **rule explanation** for auditability

---

## 10. Multi-Currency & Localization

- `Currency` and `Language` are platform configuration entities.
- Money fields carry `amount` + `currencyCode`.
- Labels and document templates are translation-aware.
- Number sequences are tenant- and context-scoped (quote no., policy no.).

---

## 11. Open Modeling Notes (Deferred Detail)

- Exact claim lifecycle states — Phase 10+
- Commission accounting depth — Phase 10/15
- Shared vs tenant-private field library promotion workflow — Phase 3/5
- Platform-level product templates vs tenant clones — Product Factory (Phase 6)

These do not block Phase 1 foundation.
