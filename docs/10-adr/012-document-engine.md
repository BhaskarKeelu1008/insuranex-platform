# ADR 012 — Production Document Engine

## Status

Accepted — Phase 16

## Context

Phase 7 provided a foundation-only document path (`TextScheduleRenderer` + `LocalDevelopmentStorage` + `policy_documents`). Phase 16 requires configuration-driven templates, PDF rendering, durable jobs, localization, branding, and historical immutability without product-specific document services.

## Decisions

### Generic `documents` is authoritative

Generated outputs (PDF/HTML) are stored in `documents` with:

- `template_version_id` (historical pin)
- `generation_key` (idempotency)
- `checksum` / `size_bytes`
- `source_type` / `source_id` / `source_version_id`

### Compatibility with `policy_documents`

Phase 7 `policy_documents` remains for existing policy UI/API. Generation dual-writes a compatibility row pointing at the same storage object and records `metadata.documentId`.

### Dedicated template tables (not Configuration Engine rows)

Templates use `document_templates` + `document_template_versions` with the **same lifecycle statuses** as Configuration Engine (`DRAFT` → … → `PUBLISHED`), but separate tables so template HTML/CSS and page settings are first-class and Studio-friendly. `configuration_items.componentType=DOCUMENT` remains available for future linking; Phase 16 does not require it.

### Safe templates

Only `{{dotted.path}}` placeholders from an allowlisted variable registry. No JavaScript evaluation, no script tags, no CSS expression/`javascript:` URLs.

### Renderer abstraction

`PdfRenderer` → `HtmlPdfRenderer` (Puppeteer) or `HtmlFallbackRenderer` (tests/local without Chromium). Business modules never import Puppeteer/S3.

### Storage abstraction

`DocumentStorage` → `LocalDevelopmentStorage` | `S3Storage`. Provider selected via `DOCUMENT_STORAGE_PROVIDER`.

### Document jobs ≠ financial outbox

`document_generation_jobs` is a separate durable queue claimed with `FOR UPDATE SKIP LOCKED`. `financial_events` remains finance-only.

### Snapshot principle

Document context is built from policy/claim version snapshots and tenant experience branding at generation time. Regenerating creates a **new** document; old rows become `SUPERSEDED`.

## Consequences

- Motor / Property / Drone share one engine via product-agnostic templates + assignments.
- Historical documents remain tied to their `template_version_id`.
- Worker processes finance outbox and document jobs in one process loop.
