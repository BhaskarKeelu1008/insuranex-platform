# Phase 16 — Document Template CMS

Admin Studio: **Documents → Templates / Generated / Variables**.

## Lifecycle

DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED (prior PUBLISHED → SUPERSEDED)

Published versions are immutable. Regeneration creates a new document using the currently published template.

## APIs

- `GET/POST /document-templates`
- `POST /document-templates/:id/versions`
- `POST .../validate|submit|approve|publish`
- `POST .../preview` (demo context; never writes production docs)
- `GET /document-variables`
- `GET /documents`, `GET /documents/:id/download`
- `POST /documents/generate`, `POST /documents/:id/regenerate`

## Permissions

`DOCUMENT:VIEW|CREATE|EDIT|VALIDATE|SUBMIT|APPROVE|PUBLISH|GENERATE|DOWNLOAD|REGENERATE`
