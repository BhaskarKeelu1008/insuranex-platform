# Observability (Phase 20)

Package: `@insuranex/observability`

## Structured logging

`createLogger({ service })` emits **one JSON object per line** to stdout:

```json
{
  "level": "info",
  "message": "api.started",
  "timestamp": "2026-08-10T08:00:00.000Z",
  "service": "api",
  "operation": "bootstrap",
  "status": "success",
  "port": 3000
}
```

Levels: `debug` | `info` | `warn` | `error` (via `LOG_LEVEL`, default `info`).

Common fields: `correlationId`, `requestId`, `tenantId`, `userId`, `module`, `operation`, `durationMs`, `status`, `errorCode`.

## correlationId vs requestId

| Field | Purpose |
|-------|---------|
| `correlationId` | End-to-end journey id across API → worker → audit / jobs. Prefer client-supplied when valid; otherwise server generates a UUID. |
| `requestId` | Per-hop / per-request identifier. Do **not** confuse with database entity UUIDs. |

Both are sanitized on ingress (`sanitizeCorrelationId` / `sanitizeRequestId`): UUID or safe token (`[A-Za-z0-9._:-]`, 8–128 chars). Oversized or unsafe values are rejected and replaced with a new UUID.

## HTTP headers

| Header | Direction |
|--------|-----------|
| `X-Correlation-ID` | Inbound accepted when sanitized; always echoed on response |
| `X-Request-ID` | Same pattern for per-hop id |

CORS allowlist exposes both headers (`exposedHeaders`). Clients should send `X-Correlation-ID` on login and subsequent calls to stitch UI actions to logs.

## Redaction rules

`redactObject` / logger emission:

- Keys matching `/password|passwd|secret|token|authorization|api[_-]?key|jwt|credential|connectionstring|private[_-]?key/i` → `[REDACTED]`
- Nested objects are walked recursively
- Very long strings (>2000 chars) are truncated with `…[truncated]`

Never log raw JWT bodies, passwords, or connection strings.

## Worker log fields

Worker uses the same logger (`service: worker`) and should include:

- `workerId`
- `correlationId` when processing a job that carries one (e.g. document jobs)
- `operation` / `status` / `errorCode` on success/failure
- Queue/job identifiers (event id, job id) — not secrets

## Audit metadata correlationId

`AuditService` merges `correlationId` from `RequestContext` into `audit_logs.metadata` when present. List/filter APIs support `?correlationId=` for operator investigation.

## Async document jobs

Migration `0018` adds `document_generation_jobs.correlation_id` so PDF/render work can be joined to the originating API request.

## Related

- [ADR 016](./10-adr/016-observability.md)
- [Operations runbook](./51-operations-runbook.md)
