# SaaS Administration (Phase 19)

Platform operator and tenant administrator boundaries in InsuraNex Studio.

## Platform vs tenant admin

| Concern | Platform admin | Tenant admin |
|---------|----------------|--------------|
| Create tenants | Yes (`TENANT:CREATE`) | No |
| List all tenants | Yes | No (own tenant only) |
| Suspend / deactivate | Yes | No |
| Clone configuration between tenants | Yes | No |
| Edit tenant profile | Yes (any tenant) | Yes (own tenant, `TENANT:EDIT`) |
| Run onboarding steps | Yes | Yes (`ONBOARDING:EDIT`) |
| Activate tenant | Yes (after readiness) | Yes (own tenant) |
| Branding / localization | Via Experience Engine | Via Experience Engine |
| Invite users | Yes | Yes (tenant-scoped) |

Platform identity uses the `platform` tenant code (or equivalent principal with `TENANT:CREATE`). Tenant context always comes from the JWT — never from a client-supplied authoritative `tenantId`.

Cross-tenant reads return `404` for non-platform principals (fail closed, ADR 008).

## Studio sections

Phase 19 adds a **SaaS** area for platform operators. Onboarding steps deep-link into existing Studio modules via safe route keys — no duplicate CRUD screens.

| Route key | Studio path | Domain |
|-----------|-------------|--------|
| `tenant.profile` | `/saas/tenants/:tenantId/profile` | Tenant identity |
| `tenant.branding` | `/experience` | Experience Engine |
| `tenant.localization` | `/experience` | Experience Engine |
| `tenant.currency` | `/experience` | Experience Engine |
| `tenant.users` | `/security/users` | IAM |
| `tenant.roles` | `/security/roles` | IAM |
| `tenant.readiness` | `/saas/tenants/:tenantId/readiness` | Onboarding |
| `tenant.activate` | `/saas/tenants/:tenantId` | Lifecycle |
| `insurance.lobs` | `/insurance/lobs` | Insurance config |
| `insurance.products` | `/insurance/products` | Product Factory |
| `configuration.fields` | `/configuration/fields` | Field library |
| `configuration.items` | `/configuration/items` | Business rules |
| `forms` | `/forms` | Form engine |
| `workflows.definitions` | `/workflows/definitions` | Workflow engine |
| `documents.templates` | `/documents/templates` | Document engine |
| `notifications.definitions` | `/notifications/definitions` | Notification engine |
| `distribution.channels` | `/distribution/channels` | Distribution |
| `reinsurance.programs` | `/reinsurance/programs` | Reinsurance |
| `finance.coa` | `/finance/accounts` | Finance |

Steps render `setupPath` from the server-resolved map — clients must not construct arbitrary navigation URLs.

## Platform dashboard metrics

`GET /saas/dashboard` (platform admin only):

| Metric | Source |
|--------|--------|
| `total` | Count of all tenants |
| `active` | `status = ACTIVE` |
| `provisioning` | `status = PROVISIONING` |
| `suspended` | `status = SUSPENDED` |
| `deactivated` | `DEACTIVATED` + legacy `INACTIVE` |
| `onboarding` | Onboarding instances `IN_PROGRESS` |

## Tenant detail

`GET /saas/tenants/:id` returns:

- **tenant** — profile fields (`display_name`, `legal_name`, contact, `version_number`, lifecycle timestamps)
- **onboarding** — instance status, progress, current step (if started)
- **readiness** — check list with `PASS` / `FAIL` / `WARN` / `SKIP`

Create tenant (`POST /saas/tenants`) atomically seeds:

- `tenant_experience` + default locale (Experience Engine defaults)
- `TENANT_ADMIN` role with full permission catalog
- Optional initial admin user
- Status `PROVISIONING` + best-effort onboarding start from `templateCode` (default `STANDARD_INSURANCE_TENANT`)

## Branding & localization (Experience Engine reuse)

Phase 19 does **not** introduce a parallel branding or i18n store.

| Setup step | Engine | Tables / APIs |
|------------|--------|---------------|
| Branding | `@insuranex/experience-engine` | `tenant_experience.theme` via `/experience` |
| Localization | Experience + translations | `tenant_locales`, `default_locale` |
| Currency | Experience | `tenant_experience.currency` |

Readiness checks read the same Experience tables the runtime uses (`validateTheme()`, locale enablement, currency code). White-label rules from [11-experience-engine.md](./11-experience-engine.md) apply unchanged.

Configuration packages may export/import Experience snapshots (theme, locale, currency) — see [47-configuration-packages.md](./47-configuration-packages.md).

## Operational notes

- Provisioning tenants may log in (`canTenantLogin`) but cannot transact until `ACTIVE`
- Suspended tenants cannot log in; reactivation restores access without re-onboarding
- Deactivated tenants are terminal — no automatic re-provision
- All lifecycle and onboarding mutations are audit-logged
