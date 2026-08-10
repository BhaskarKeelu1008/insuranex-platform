# Configuration Packages (Phase 19)

Export, import, and clone **configuration-only** snapshots between tenants.

## Scope

Configuration packages move setup artifacts — not transactional data, identities, or secrets.

| In scope | Out of scope |
|----------|--------------|
| Experience (theme, locale, currency, timezone) | Users, passwords, tokens |
| LOB / product code references | Customers, policies, claims |
| Workflow / document / notification definition refs | Payments, journals, financial events |
| | Audit logs, invitations, secrets |

Packages are validated in `@insuranex/tenant-engine` before any write.

## Schema

```json
{
  "schemaVersion": "insuranex.config.v1",
  "sourceTenantCode": "acme-insurance",
  "exportedAt": "2026-08-10T12:00:00.000Z",
  "experience": { "defaultLocale": "en-US", "timezone": "UTC", "currency": {}, "theme": {} },
  "lobs": [{ "code": "MOTOR", "name": "Motor" }],
  "products": [{ "code": "COMP", "name": "Comprehensive", "lobCode": "MOTOR" }],
  "workflows": [{ "code": "QUOTE_APPROVAL", "name": "Quote Approval", "resourceType": "QUOTE" }],
  "documentTemplates": [{ "code": "POLICY_SCHEDULE", "name": "Policy Schedule" }],
  "notificationDefinitions": [{ "code": "POLICY_ISSUED", "eventCode": "POLICY_ISSUED", "name": "Policy Issued" }]
}
```

`schemaVersion` must equal `insuranex.config.v1` — reject unknown versions.

## Forbidden payload fields

Top-level keys rejected by validator:

`users`, `passwords`, `passwordHashes`, `tokens`, `secrets`, `customers`, `policies`, `claims`, `payments`, `financialEvents`, `journals`, `auditLogs`, `invitations`

Validation returns `FORBIDDEN_FIELD:<key>` or `UNSUPPORTED_SCHEMA_VERSION`. Import aborts on any error.

## Export

`exportConfiguration(tenantId)`:

1. Reads configuration references from tenant-scoped domain tables
2. Builds payload via `buildEmptyConfigurationPackage()` + sections
3. Computes SHA-256 checksum
4. Persists row in `tenant_configuration_packages` (audit trail)
5. Returns payload + `packageId` + checksum

Export never includes user rows or credential material.

## Import

`importConfiguration(tenantId, { package, dryRun? })`:

1. `validateConfigurationPackage()` — schema + denylist
2. `dryRun: true` — validation only, no writes
3. Otherwise transactional merge into **target tenant only**:
   - Experience fields merged into existing `tenant_experience` row
   - Missing LOB codes created as stubs (`status = ACTIVE`)
   - Products / workflows / documents / notifications — extend in place as Phase 19 foundation allows; no overwrite of transactional rows

Import is **additive for missing codes** — it does not bulk-delete target tenant configuration.

## Clone

`cloneConfiguration(targetTenantId, { sourceTenantId })`:

- **Platform admin only** (`TENANT:CREATE`)
- Exports source → strips forbidden identity keys → imports to target
- Rejects `sourceTenantId === targetTenantId` (`CLONE_SAME_TENANT`)

Use clone to bootstrap a new provisioning tenant from a golden reference tenant.

## Import safety

| Control | Behavior |
|---------|----------|
| Schema gate | Wrong version → reject |
| Denylist | Forbidden top-level keys → reject |
| Tenant scope | All writes use authenticated target `tenantId` |
| Dry run | Validate without mutation |
| Audit | `CONFIGURATION_EXPORTED`, `CONFIGURATION_IMPORTED` |
| Checksum | Stored on export for operator verification |

No PII or secrets in package payload or audit metadata.

## Isolation

- Packages stored per tenant in `tenant_configuration_packages`
- Import/export require tenant access (`requireTenantAccess`)
- Clone requires platform admin + write access to target
- Cross-tenant export reads source only after platform authorization
- Application-level `tenant_id` filtering (ADR 008) — packages cannot leak rows across tenants

Packages are **not** a backup/restore mechanism for production transactional data.
