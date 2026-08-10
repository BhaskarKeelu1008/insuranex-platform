# Notification Templates (Phase 18)

## Model

- `notification_templates` — catalog by `(tenant, code, channel)`
- `notification_template_versions` — versioned + localized content

Lifecycle: `DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED → SUPERSEDED / RETIRED`

Published versions are **immutable**. Historical deliveries pin `templateVersionId`.

## Locales

Supported: `en-US`, `vi-VN`, `zh-CN`, `hi-IN`.

Resolution never yields an empty message (falls back to `en-US` / event code).

## Variables

Allowlisted registry in `@insuranex/notification-engine` (`NOTIFICATION_VARIABLE_REGISTRY`).

Unknown `{{paths}}` are rejected on validate/publish.

## Branding

Email shell uses Experience Engine theme snapshot (`logoUrl`, primary color, tenant name, footer, support, legal) pinned on the notification row at create time.

## Preview

`POST /notification-templates/:id/preview` renders with sample context — **no delivery**.

## Security

- Reject `javascript:`, `data:`, script/iframe/event-handler markup
- CTA hrefs limited to safe internal paths when present
