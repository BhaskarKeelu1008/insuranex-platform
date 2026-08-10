# Notification & Communication Engine (Phase 18)

Generic, configuration-driven notifications for InsuraNex.

## Architecture

```
Domain / Workflow Event
        ↓
NotificationEventPublisher (durable)
        ↓
Definition (event → channels / recipients / template)
        ↓
Template + Locale + Brand snapshot
        ↓
RecipientResolver
        ↓
notification_deliveries (PENDING)
        ↓
Worker (SKIP LOCKED)
        ↓
Channel → Provider → Delivery status
```

Business modules **must not** call `sendEmail()` / `sendWhatsApp()` directly.

## Package

`@insuranex/notification-engine`

- Safe `{{variable}}` templates (no JS/SQL eval)
- Locale fallback: requested → user → tenant → `en-US`
- Provider abstractions: Email / SMS / WhatsApp / Push
- Console providers for local development
- Claim/process deliveries with `FOR UPDATE SKIP LOCKED`
- Idempotent publish (`tenantId + idempotencyKey`)

## Channels

| Channel | Phase 18 |
|---------|----------|
| IN_APP  | Required (persistent bell + center) |
| EMAIL   | Required (ConsoleEmailProvider) |
| SMS     | Interface + ConsoleSmsProvider |
| WHATSAPP| Interface + ConsoleWhatsAppProvider |
| PUSH    | Interface + NoopPushProvider |

## Outbox boundary

**Do not** use `financial_events` for notifications.

Dedicated table: `notification_deliveries` (see ADR 014).

Worker processes: finance outbox **+** document jobs **+** notification deliveries.

## Delivery semantics

- At-most-once **internal** claim via SKIP LOCKED
- Idempotent provider keys where supported
- **Not** exactly-once external delivery (provider may accept then timeout)

## Integrations

| Event | Source |
|-------|--------|
| QUOTE_APPROVAL_REQUIRED | Quotes submit / workflow start |
| POLICY_ISSUED | Policy issuance |
| CLAIM_REGISTERED | FNOL register |
| WORKFLOW_TASK_* / APPROVED / REJECTED | Workflow emitter |
| DOCUMENT_GENERATED | Document generation success |

## Security

- Tenant-scoped queries
- RBAC `NOTIFICATION:*`
- Safe internal `routeKey` map (no arbitrary URLs)
- HTML sanitization / unsafe link rejection
- PII masking in logs
- No provider secrets in templates or audit metadata

## APIs

See controller routes under `/notifications/*`, `/notification-templates/*`, `/notification-deliveries/*`, `/me/notifications*`.

## Configuration

```
NOTIFICATION_MAX_ATTEMPTS=8
NOTIFICATION_BACKOFF_MS=1000,5000,15000,60000
NOTIFICATION_BATCH_SIZE=20
NOTIFICATION_POLL_MS=2000
```
