# Notification Delivery (Phase 18)

## Tables

- `notifications` — event instance (idempotent)
- `notification_deliveries` — per channel/recipient job
- `notification_in_app` — persistent inbox
- `notification_preferences` — optional channel toggles

## Statuses

`PENDING → PROCESSING → SENT | RETRY | FAILED | CANCELLED` (+ `DELIVERED` reserved)

## Worker

`apps/worker` claims deliveries with `FOR UPDATE SKIP LOCKED`.

Two workers cannot process the same delivery concurrently.

## Retry

Configurable max attempts + backoff. Permanent errors (invalid recipient/template) fail without infinite retry.

## Preferences

Optional notifications respect user preferences.

Mandatory definitions (`isMandatory`) bypass preference disables.

## Quiet hours

Foundation only (priority + scheduling fields). Non-critical delay may use `scheduledAt` / `availableAt`.

## Observability

Delivery metadata includes `notificationId`, `deliveryId`, `tenantId`, `eventCode`, `resourceType`, `resourceId`, `channel`, `provider`, correlation id.

Logs mask emails/phones and redact secrets.
