# ADR 014 — Notification Engine Outbox Boundary

## Status

Accepted (Phase 18)

## Context

Phase 14 introduced `financial_events` for durable finance posting.

Phase 16 introduced dedicated `document_generation_jobs` (not finance outbox).

Phase 18 needs durable notification delivery with retry/concurrency independent of accounting.

## Decision

1. **Do not** reuse `financial_events` for notifications.
2. Use dedicated `notification_deliveries` as the notification job/outbox table.
3. Extend `apps/worker` with a third claim loop (finance + documents + notifications).
4. External delivery is **at-most-once internal claim** + **idempotent provider keys** — not exactly-once provider delivery.

## Consequences

- Finance integrity remains finance-specific.
- Notification failures/retries do not block journals.
- Operators inspect deliveries in Studio Notifications dashboard.
- Providers remain swappable (console → SES/Meta/etc.) without domain rewrites.
