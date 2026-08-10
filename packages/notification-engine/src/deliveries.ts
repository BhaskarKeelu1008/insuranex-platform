/**
 * Durable notification delivery claim/process (PostgreSQL SKIP LOCKED).
 * Separate from financial_events and document_generation_jobs.
 *
 * Delivery semantics (ADR 014):
 * - At-most-once internal job claim via SKIP LOCKED
 * - Idempotent provider request keys where supported
 * - NOT exactly-once external delivery (providers may accept then timeout)
 */
import {
  notificationDeliveries,
  notificationInApp,
  notifications,
  notificationPreferences,
  notificationTemplateVersions,
  type Database,
} from '@insuranex/database';
import { and, eq, sql } from 'drizzle-orm';

import { pickLocaleVariant, resolveNotificationLocale } from './locale';
import { sanitizeLogMeta } from './mask';
import {
  createDefaultProviders,
  type ProviderBundle,
} from './providers';
import {
  interpolateNotificationTemplate,
  renderBrandedEmailHtml,
} from './template';

export type NotificationRetryConfig = {
  maxAttempts: number;
  pollBatchSize: number;
  pollIntervalMs: number;
  processingTimeoutMs: number;
  backoffMs: number[];
};

export function loadNotificationRetryConfig(
  env: NodeJS.ProcessEnv = process.env,
): NotificationRetryConfig {
  const backoff = (env.NOTIFICATION_BACKOFF_MS ?? '1000,5000,15000,60000')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return {
    maxAttempts: Math.max(1, Number(env.NOTIFICATION_MAX_ATTEMPTS ?? 8) || 8),
    pollBatchSize: Math.max(1, Number(env.NOTIFICATION_BATCH_SIZE ?? 20) || 20),
    pollIntervalMs: Math.max(200, Number(env.NOTIFICATION_POLL_MS ?? 2000) || 2000),
    processingTimeoutMs: Math.max(5000, Number(env.NOTIFICATION_TIMEOUT_MS ?? 120_000) || 120_000),
    backoffMs: backoff.length ? backoff : [1000, 5000, 15000, 60000],
  };
}

export type ClaimedNotificationDelivery = typeof notificationDeliveries.$inferSelect;

export async function claimNotificationDeliveries(
  db: Database,
  args: { workerId: string; config: NotificationRetryConfig; now?: Date },
): Promise<ClaimedNotificationDelivery[]> {
  const now = args.now ?? new Date();
  const staleBefore = new Date(now.getTime() - args.config.processingTimeoutMs);
  const batchSize = args.config.pollBatchSize;

  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM notification_deliveries
        WHERE (
          (status IN ('PENDING', 'RETRY') AND available_at <= ${now})
          OR (status = 'PROCESSING' AND locked_at IS NOT NULL AND locked_at < ${staleBefore})
        )
        ORDER BY available_at ASC, created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${batchSize}
      )
      UPDATE notification_deliveries d
      SET
        status = 'PROCESSING',
        attempt_count = d.attempt_count + 1,
        locked_at = ${now},
        locked_by = ${args.workerId},
        updated_at = ${now},
        last_error = NULL
      FROM candidate
      WHERE d.id = candidate.id
      RETURNING d.*
    `);
    const rows = (result as { rows?: Record<string, unknown>[] }).rows ?? [];
    return rows.map(mapDeliveryRow);
  });
}

function mapDeliveryRow(row: Record<string, unknown>): ClaimedNotificationDelivery {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    notificationId: String(row.notification_id),
    channel: row.channel as ClaimedNotificationDelivery['channel'],
    provider: String(row.provider),
    recipientType: String(row.recipient_type),
    recipientUserId: row.recipient_user_id ? String(row.recipient_user_id) : null,
    recipientAddress: row.recipient_address ? String(row.recipient_address) : null,
    templateId: row.template_id ? String(row.template_id) : null,
    templateVersionId: row.template_version_id ? String(row.template_version_id) : null,
    locale: String(row.locale ?? 'en-US'),
    renderedSubject: row.rendered_subject ? String(row.rendered_subject) : null,
    renderedBody: row.rendered_body ? String(row.rendered_body) : null,
    status: row.status as ClaimedNotificationDelivery['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    availableAt: new Date(String(row.available_at)),
    scheduledAt: row.scheduled_at ? new Date(String(row.scheduled_at)) : null,
    lockedAt: row.locked_at ? new Date(String(row.locked_at)) : null,
    lockedBy: row.locked_by ? String(row.locked_by) : null,
    sentAt: row.sent_at ? new Date(String(row.sent_at)) : null,
    failedAt: row.failed_at ? new Date(String(row.failed_at)) : null,
    lastError: row.last_error ? String(row.last_error) : null,
    providerMessageId: row.provider_message_id ? String(row.provider_message_id) : null,
    idempotencyKey: String(row.idempotency_key),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

export async function markNotificationDeliveryFailure(
  db: Database,
  args: {
    delivery: ClaimedNotificationDelivery;
    err: unknown;
    config: NotificationRetryConfig;
  },
): Promise<'RETRY' | 'FAILED'> {
  const message = args.err instanceof Error ? args.err.message : String(args.err);
  const permanent =
    message.includes('NOTIFICATION_INVALID_RECIPIENT') ||
    message.includes('NOTIFICATION_TEMPLATE_NOT_FOUND') ||
    message.includes('NOTIFICATION_TEMPLATE_NOT_PUBLISHED') ||
    message.includes('NOTIFICATION_VARIABLE_NOT_ALLOWED');

  const attempts = args.delivery.attemptCount;
  const now = new Date();

  if (permanent || attempts >= args.config.maxAttempts) {
    await db
      .update(notificationDeliveries)
      .set({
        status: 'FAILED',
        failedAt: now,
        lastError: message.slice(0, 2000),
        lockedAt: null,
        lockedBy: null,
        updatedAt: now,
      })
      .where(eq(notificationDeliveries.id, args.delivery.id));
    return 'FAILED';
  }

  const delay =
    args.config.backoffMs[Math.min(attempts - 1, args.config.backoffMs.length - 1)] ?? 5000;
  await db
    .update(notificationDeliveries)
    .set({
      status: 'RETRY',
      availableAt: new Date(now.getTime() + delay),
      lastError: message.slice(0, 2000),
      lockedAt: null,
      lockedBy: null,
      updatedAt: now,
    })
    .where(eq(notificationDeliveries.id, args.delivery.id));
  return 'RETRY';
}

export async function processNotificationDelivery(
  db: Database,
  args: {
    delivery: ClaimedNotificationDelivery;
    providers?: ProviderBundle;
  },
): Promise<void> {
  const providers = args.providers ?? createDefaultProviders();
  const delivery = args.delivery;

  const [notification] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, delivery.notificationId),
        eq(notifications.tenantId, delivery.tenantId),
      ),
    )
    .limit(1);
  if (!notification) {
    throw new Error('NOTIFICATION_NOT_FOUND');
  }

  // Preference enforcement (mandatory definitions bypass)
  const isMandatory = Boolean((notification.contextSnapshot as Record<string, unknown>)?.isMandatory);
  if (!isMandatory && delivery.recipientUserId) {
    const [pref] = await db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.tenantId, delivery.tenantId),
          eq(notificationPreferences.userId, delivery.recipientUserId),
          eq(notificationPreferences.eventCode, notification.eventCode),
          eq(notificationPreferences.channel, delivery.channel),
        ),
      )
      .limit(1);
    if (pref && pref.enabled === false) {
      const now = new Date();
      await db
        .update(notificationDeliveries)
        .set({
          status: 'CANCELLED',
          lastError: 'PREFERENCE_DISABLED',
          lockedAt: null,
          lockedBy: null,
          updatedAt: now,
        })
        .where(eq(notificationDeliveries.id, delivery.id));
      return;
    }
  }

  const context = {
    ...(notification.contextSnapshot as Record<string, unknown>),
    ...(notification.brandSnapshot as Record<string, unknown>),
  };
  const brand = (notification.brandSnapshot as Record<string, unknown>) ?? {};

  let subject = delivery.renderedSubject ?? '';
  let body = delivery.renderedBody ?? '';
  let title = String((context.notification as { title?: string } | undefined)?.title ?? '');

  if (delivery.templateVersionId) {
    const [version] = await db
      .select()
      .from(notificationTemplateVersions)
      .where(eq(notificationTemplateVersions.id, delivery.templateVersionId))
      .limit(1);
    if (!version) throw new Error('NOTIFICATION_TEMPLATE_NOT_FOUND');
    // Historical deliveries may pin SUPERSEDED versions; reject drafts/other.
    if (version.status !== 'PUBLISHED' && version.status !== 'SUPERSEDED') {
      throw new Error('NOTIFICATION_TEMPLATE_NOT_PUBLISHED');
    }
    subject = interpolateNotificationTemplate(version.subject ?? '', context, { html: false });
    title = interpolateNotificationTemplate(version.title ?? version.subject ?? 'Notification', context, {
      html: false,
    });
    const textBody = interpolateNotificationTemplate(version.bodyText ?? '', context, { html: false });
    const htmlBody = version.bodyHtml
      ? interpolateNotificationTemplate(version.bodyHtml, context, { html: true })
      : textBody.replace(/\n/g, '<br/>');
    body =
      delivery.channel === 'EMAIL'
        ? renderBrandedEmailHtml({
            title,
            bodyHtml: htmlBody || `<p>${escapePlain(textBody)}</p>`,
            brand: {
              companyName: String(brand.companyName ?? brand['brand.companyName'] ?? ''),
              logoUrl: String(brand.logoUrl ?? brand['brand.logoUrl'] ?? ''),
              primaryColor: String(brand.primaryColor ?? brand['brand.primaryColor'] ?? '#0f766e'),
              footer: String(brand.footer ?? brand['brand.footer'] ?? ''),
              supportContact: String(brand.supportContact ?? brand['brand.supportContact'] ?? ''),
              legalText: String(brand.legalText ?? brand['brand.legalText'] ?? ''),
            },
            ctaLabel: String((context.action as { label?: string } | undefined)?.label ?? ''),
            ctaHref: undefined,
          })
        : textBody || title;
  }

  if (!body.trim() && !title.trim()) {
    // Never produce empty message — fallback
    title = notification.eventCode;
    body = `Notification: ${notification.eventCode}`;
  }

  let providerMessageId: string | null = null;
  const providerName =
    delivery.channel === 'EMAIL'
      ? providers.email.name
      : delivery.channel === 'SMS'
        ? providers.sms.name
        : delivery.channel === 'WHATSAPP'
          ? providers.whatsapp.name
          : delivery.channel === 'PUSH'
            ? providers.push.name
            : 'in_app';

  if (delivery.channel === 'IN_APP') {
    if (!delivery.recipientUserId) {
      throw new Error('NOTIFICATION_INVALID_RECIPIENT');
    }
    const route = (notification.contextSnapshot as Record<string, unknown>).route as
      | { key?: string; params?: Record<string, string> }
      | undefined;
    await db.insert(notificationInApp).values({
      tenantId: delivery.tenantId,
      notificationId: delivery.notificationId,
      deliveryId: delivery.id,
      recipientUserId: delivery.recipientUserId,
      title: title || subject || notification.eventCode,
      body: typeof body === 'string' ? body.replace(/<[^>]+>/g, '').slice(0, 4000) : String(body),
      priority: notification.priority,
      eventCode: notification.eventCode,
      resourceType: notification.resourceType,
      resourceId: notification.resourceId,
      routeKey: route?.key ?? null,
      routeParams: route?.params ?? {},
    });
    providerMessageId = `in-app-${delivery.id}`;
  } else if (delivery.channel === 'EMAIL') {
    const to = delivery.recipientAddress;
    if (!to) throw new Error('NOTIFICATION_INVALID_RECIPIENT');
    const result = await providers.email.send({
      to,
      subject: subject || title || notification.eventCode,
      html: body,
      text: body.replace(/<[^>]+>/g, ' '),
      idempotencyKey: delivery.idempotencyKey,
      correlationId: delivery.id,
    });
    providerMessageId = result.providerMessageId;
  } else if (delivery.channel === 'SMS') {
    const to = delivery.recipientAddress;
    if (!to) throw new Error('NOTIFICATION_INVALID_RECIPIENT');
    const result = await providers.sms.send({
      to,
      body: body.slice(0, 480),
      idempotencyKey: delivery.idempotencyKey,
    });
    providerMessageId = result.providerMessageId;
  } else if (delivery.channel === 'WHATSAPP') {
    const to = delivery.recipientAddress;
    if (!to) throw new Error('NOTIFICATION_INVALID_RECIPIENT');
    const result = await providers.whatsapp.send({
      to,
      body,
      idempotencyKey: delivery.idempotencyKey,
    });
    providerMessageId = result.providerMessageId;
  } else if (delivery.channel === 'PUSH') {
    if (!delivery.recipientUserId) throw new Error('NOTIFICATION_INVALID_RECIPIENT');
    const result = await providers.push.send({
      userId: delivery.recipientUserId,
      title: title || subject || notification.eventCode,
      body: body.slice(0, 500),
      idempotencyKey: delivery.idempotencyKey,
    });
    providerMessageId = result.providerMessageId;
  } else {
    throw new Error('NOTIFICATION_INVALID_CHANNEL');
  }

  const now = new Date();
  await db
    .update(notificationDeliveries)
    .set({
      status: 'SENT',
      sentAt: now,
      provider: providerName,
      providerMessageId,
      renderedSubject: subject || title,
      renderedBody: body.slice(0, 50_000),
      lockedAt: null,
      lockedBy: null,
      updatedAt: now,
      metadata: sanitizeLogMeta({
        ...(delivery.metadata ?? {}),
        correlationId: delivery.id,
        eventCode: notification.eventCode,
        resourceType: notification.resourceType,
        resourceId: notification.resourceId,
      }),
    })
    .where(eq(notificationDeliveries.id, delivery.id));
}

function escapePlain(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export { resolveNotificationLocale, pickLocaleVariant };
