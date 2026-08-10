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
DOCUMENT_PDF_EXECUTABLE_PATH=   # optional absolute Chrome/Chromium path
DOCUMENT_GENERATION_SYNC=true
DOCUMENT_JOB_BATCH_SIZE=10
DOCUMENT_JOB_MAX_ATTEMPTS=8
S3_BUCKET=
S3_REGION=
S3_ENDPOINT=
S3_ACCESS_KEY=
S3_SECRET_KEY=
```

`DOCUMENT_STORAGE_ROOT` is resolved from the API/worker process working directory (typically `apps/api` or `apps/worker`). The recommended value `../../.local/document-storage` stores files under the monorepo `.local/` folder (gitignored).

### Local PDF rendering (Puppeteer)

`DOCUMENT_PDF_RENDERER` defaults to `puppeteer` when unset. Real PDFs need the Chromium build that matches the installed `puppeteer` package version.

1. Install workspace deps: `pnpm install`
2. Download Chrome into the Puppeteer cache (user home — not the repo):

```bash
pnpm docs:install-chrome
```

3. Set in `.env` (never commit secrets or machine paths):

```
DOCUMENT_PDF_RENDERER=puppeteer
DOCUMENT_GENERATION_SYNC=true
DOCUMENT_STORAGE_PROVIDER=local
DOCUMENT_STORAGE_ROOT=../../.local/document-storage
```

Optional: point at a system browser with `DOCUMENT_PDF_EXECUTABLE_PATH` (or `PUPPETEER_EXECUTABLE_PATH`).

If Chromium cannot launch, generation returns stable `DOCUMENT_RENDERER_UNAVAILABLE` (HTTP 503) without filesystem paths or stack traces. For template-only local work without Chrome, set `DOCUMENT_PDF_RENDERER=html` (stores HTML, not PDF).

See ADR 012.
