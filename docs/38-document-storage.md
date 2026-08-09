# Phase 16 — Document Storage

## Abstraction

`DocumentStorage.save/read` — no business module talks to S3 directly.

## Local

`LocalDevelopmentStorage` under `DOCUMENT_STORAGE_ROOT`. Path traversal blocked.

## S3-compatible

`S3Storage` via `@aws-sdk/client-s3`. Objects are private (no public ACL). Access only after RBAC download API.

## Integrity

SHA-256 checksum + size stored on `documents`.
