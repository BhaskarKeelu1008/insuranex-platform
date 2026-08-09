# Phase 16 — Document Engine

Configuration-driven document generation for InsuraNex.

## Flow

```
Business request → document_generation_jobs → Worker claim (SKIP LOCKED)
  → Resolve template version → Build context from snapshot
  → Safe HTML interpolate → PdfRenderer → DocumentStorage
  → documents row (immutable) + optional policy_documents mirror
```

## Packages

- `@insuranex/document-engine` — variables, templates, storage, PDF renderers, job claim/process
- API `DocumentsModule` — Studio CRUD, generate/regenerate/download
- `apps/worker` — finance outbox + document jobs

## Environment

```
DOCUMENT_STORAGE_PROVIDER=local|s3
DOCUMENT_STORAGE_ROOT=../../.local/document-storage
DOCUMENT_PDF_RENDERER=html|puppeteer
DOCUMENT_GENERATION_SYNC=true
DOCUMENT_JOB_BATCH_SIZE=10
DOCUMENT_JOB_MAX_ATTEMPTS=8
S3_BUCKET=
S3_REGION=
S3_ENDPOINT=
S3_ACCESS_KEY=
S3_SECRET_KEY=
```

See ADR 012.
