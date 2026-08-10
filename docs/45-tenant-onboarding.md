# Tenant Onboarding (Phase 19)

Configuration-driven tenant provisioning and activation orchestration for InsuraNex.

## Architecture

```
Platform / Tenant Admin
        ↓
TenantsService (apps/api)
        ↓
@insuranex/tenant-engine (orchestration)
        ↓
Existing engines (Experience, IAM, Insurance, Workflow, Documents, Notifications, Finance)
        ↓
Readiness checks → Activation gate → ACTIVE
```

Business modules **must not** embed onboarding step logic in React or duplicate domain setup in a new engine. The tenant-engine coordinates setup over existing tables and APIs.

## Package

`@insuranex/tenant-engine`

- Tenant lifecycle rules (`PROVISIONING` → `ACTIVE` / `SUSPENDED` / `DEACTIVATED`)
- Onboarding template graph validation and progress
- Readiness checks over existing domain tables
- Configuration package schema validation (`insuranex.config.v1`)
- Invitation token helpers (SHA-256 hash only at rest)
- Safe Studio `setupRouteKey` map (no arbitrary URLs)

## Tenant lifecycle

| Status | Login | Transact | Notes |
|--------|-------|----------|-------|
| `PROVISIONING` | Yes (admins complete setup) | No | Default on platform create |
| `ACTIVE` | Yes | Yes | Requires readiness gate |
| `SUSPENDED` | No | No | Reversible to `ACTIVE` |
| `INACTIVE` | No | No | Legacy; treat like deactivated in dashboards |
| `DEACTIVATED` | No | No | Terminal |

Allowed transitions are enforced by `canTransitionTenantStatus()`. Optimistic locking via `tenants.version_number` on activate / suspend / deactivate.

## Onboarding instances

One `tenant_onboardings` row per tenant (unique on `tenant_id`).

| Instance status | Meaning |
|-----------------|---------|
| `NOT_STARTED` | Not yet started |
| `IN_PROGRESS` | Steps in flight |
| `BLOCKED` | Reserved for dependency failures |
| `READY` | All required steps done; awaiting activation |
| `COMPLETED` | Set when tenant moves to `ACTIVE` |
| `CANCELLED` | Abandoned instance |

Progress percent counts **required** steps only (`COMPLETED` or `SKIPPED`).

## Templates & versioning

Platform-owned templates (`tenant_id` null, `is_system = true`) or tenant-customized copies.

| Artifact | Purpose |
|----------|---------|
| `tenant_onboarding_templates` | Template definition + lifecycle status |
| `tenant_onboarding_template_versions` | Immutable published step graph (`graph` JSONB) |

Version lifecycle matches configuration artifacts: `DRAFT` → … → `PUBLISHED` → `SUPERSEDED` / `RETIRED`.

Published graph shape:

```json
{
  "code": "STANDARD_INSURANCE_TENANT",
  "name": "Standard Insurance Tenant",
  "steps": [
    {
      "code": "TENANT_PROFILE",
      "name": "Tenant Profile",
      "order": 1,
      "required": true,
      "dependsOn": [],
      "category": "Identity",
      "setupRouteKey": "tenant.profile",
      "readinessCheck": "TENANT_PROFILE"
    }
  ]
}
```

Bootstrap fallback: if no published DB template exists, `STANDARD_INSURANCE_TENANT_GRAPH` in tenant-engine is used in-memory.

## Steps & dependencies

`tenant_onboarding_steps` materializes the published graph per tenant.

- `dependsOn[]` must reference step codes in the same graph
- A step cannot complete until dependencies are `COMPLETED` or `SKIPPED`
- Optional steps may be skipped without `ONBOARDING:OVERRIDE`
- Required steps require `ONBOARDING:OVERRIDE` (or platform admin) to skip
- `setupRouteKey` resolves to Studio paths via `ONBOARDING_ROUTE_MAP` — never client-supplied URLs

## Readiness

`checkTenantReadiness()` queries existing domain tables (Experience, IAM, Insurance, Workflow, Documents, Notifications, Finance). Returns stable `messageCode` values — no raw SQL errors to clients.

Default required checks: `TENANT_PROFILE`, `BRANDING`, `LOCALIZATION`, `CURRENCY`, `ADMIN_USER`, `ROLES`, `LOB`, `PRODUCT`, `FORMS` (WARN allowed), `WORKFLOW`, `DOCUMENTS`, `NOTIFICATIONS`, `FINANCE`.

Optional: `DISTRIBUTION`, `REINSURANCE` (SKIP).

Template `readinessCheck` codes can narrow the policy per tenant.

## Activation gate

`activateTenant()` requires:

1. Valid lifecycle transition from current status to `ACTIVE`
2. `readiness.ready === true` (all required checks `PASS` or `WARN`)
3. Successful optimistic lock on `version_number`

On success: sets `activated_at`, marks onboarding `COMPLETED`, audits `TENANT_ACTIVATED`.

`canTenantTransact()` remains `ACTIVE` only — provisioning tenants configure but do not run business transactions.

## Invitations

`tenant_invitations` — email + `role_code`, 72h expiry default.

- Raw token returned **once** on create; only SHA-256 hash persisted
- Status: `PENDING` | `ACCEPTED` | `EXPIRED` | `REVOKED`
- PII masked in audit metadata

## RBAC

`RESOURCE:ACTION` permissions only — no role-name checks.

| Permission | Use |
|------------|-----|
| `TENANT:CREATE` | Platform admin — create tenants, clone config |
| `TENANT:VIEW` | View tenant profile / onboarding |
| `TENANT:EDIT` | Update profile, lifecycle, onboarding writes |
| `ONBOARDING:EDIT` | Complete steps, start onboarding |
| `ONBOARDING:OVERRIDE` | Skip required steps |

Platform principal: `tenantCode === 'platform'` or `TENANT:CREATE`. Cross-tenant access denied for non-platform users.

## Audit events

| Action | Resource type |
|--------|---------------|
| `TENANT_CREATED` | `TENANT` |
| `TENANT_UPDATED` | `TENANT` |
| `TENANT_ACTIVATED` | `TENANT` |
| `TENANT_SUSPENDED` | `TENANT` |
| `TENANT_DEACTIVATED` | `TENANT` |
| `ONBOARDING_STARTED` | `TENANT_ONBOARDING` |
| `ONBOARDING_STEP_COMPLETED` | `TENANT_ONBOARDING_STEP` |
| `ONBOARDING_STEP_SKIPPED` | `TENANT_ONBOARDING_STEP` |
| `ONBOARDING_COMPLETED` | `TENANT_ONBOARDING` |
| `USER_INVITED` | `TENANT_INVITATION` |
| `CONFIGURATION_EXPORTED` | `TENANT_CONFIGURATION_PACKAGE` |
| `CONFIGURATION_IMPORTED` | `TENANT` |

## APIs

See controller routes under `/saas/*` (platform dashboard, tenant CRUD, lifecycle, onboarding, readiness, templates, invitations, configuration packages).

| Area | Routes (summary) |
|------|-------------------|
| Platform dashboard | `GET /saas/dashboard` |
| Tenants | `GET/POST /saas/tenants`, `GET/PATCH /saas/tenants/:id` |
| Lifecycle | `POST /saas/tenants/:id/activate\|suspend\|deactivate` |
| Onboarding | `GET/POST /saas/tenants/:id/onboarding`, step complete/skip, complete onboarding |
| Readiness | `GET /saas/tenants/:id/readiness` |
| Templates | `GET /saas/onboarding-templates`, `GET /saas/onboarding-templates/:id` |
| Invitations | `GET/POST /saas/tenants/:id/invitations` |
| Config packages | export / validate-import / import / clone under `/saas/tenants/:id/configuration/*` |

See [46-saas-administration.md](./46-saas-administration.md) and [47-configuration-packages.md](./47-configuration-packages.md). ADR: [015-tenant-onboarding.md](./10-adr/015-tenant-onboarding.md).
