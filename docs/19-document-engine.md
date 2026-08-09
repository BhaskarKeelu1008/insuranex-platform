# 19 — Document Engine

## Purpose

Phase 7 introduces a replaceable document generation foundation for Policy Schedule and Policy Certificate.

Package: `@insuranex/document-engine`

## Abstractionsions

### DocumentStorage

```text
save({ tenantId, storageKey, fileName, contentType, body }) → StoredDocument
read(storageKey) → Buffer
```

Implementations:

- `LocalDevelopmentStorage` — filesystem under `DOCUMENT_STORAGE_ROOT` (default `.local/document-storage`)
- `S3Storage` — stub placeholder (throws until configured)

Policy business logic calls `documentStorage.save`, never S3 APIs directly.

### DocumentRenderer

```text
render(DocumentRenderInput) → { body, contentType, fileName }
```

`TextScheduleRenderer` produces a plain-text schedule/certificate from **snapshot fields only**.

PDF libraries can replace the renderer later without changing the Policy Engine.

## Metadata

`policy_documents` stores: type, number, storageKey, contentType, checksum, fileName, generatedAt/By — not binary blobs in PostgreSQL.

## Templates

No `MotorPolicyTemplate` / `PropertyPolicyTemplate`. Document types are generic (`POLICY_SCHEDULE`, `POLICY_CERTIFICATE`) and fed by policy snapshot data.

## Generation rule

Documents for an issued policy must use the policy/version snapshot. They must not read mutable current product configuration to reconstruct historical wording of financials or covers.
