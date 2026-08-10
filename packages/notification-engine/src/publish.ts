/**
 * NotificationEventPublisher — durable notification + delivery creation.
 * Does NOT send external communication inside the business transaction path
 * beyond inserting PENDING deliveries for the worker.
 */
import {
  notificationDefinitions,
  notificationDefinitionVersions,
  notificationDeliveries,
  notifications,
  notificationTemplates,
  notificationTemplateVersions,
  type Database,
} from '@insuranex/database';
import { and, desc, eq } from 'drizzle-orm';

import { pickLocaleVariant, resolveNotificationLocale } from './locale';
import {
  createDefaultRecipientResolver,
  type NotificationRecipientResolver,
  type RecipientType,
  type ResolvedRecipient,
} from './recipients';

export type NotificationDefinitionConfig = {
  channels: Array<'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH'>;
  templateCode: string;
  recipients: Array<{ type: RecipientType; roleCode?: string }>;
  routeKey?: string;
  routeParams?: Record<string, string>;
  sendImmediately?: boolean;
};

export type PublishNotificationEventInput = {
  tenantId: string;
  eventCode: string;
  resourceType: string;
  resourceId: string;
  context?: Record<string, unknown>;
  brandSnapshot?: Record<string, unknown>;
  idempotencyKey: string;
  locale?: string | null;
  userPreferredLocale?: string | null;
  tenantDefaultLocale?: string | null;
  scheduledAt?: Date | null;
  createdBy?: string | null;
  /** Override recipient resolver (tests / custom handlers). */
  recipientResolver?: NotificationRecipientResolver;
};

export type PublishNotificationEventResult = {
  notificationId: string | null;
  deliveryIds: string[];
  skipped: boolean;
  reason?: string;
};

export async function publishNotificationEvent(
  db: Database,
  input: PublishNotificationEventInput,
): Promise<PublishNotificationEventResult> {
  // Idempotency: return existing
  const [existing] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.tenantId, input.tenantId),
        eq(notifications.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);
  if (existing) {
    const existingDeliveries = await db
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.notificationId, existing.id));
    return {
      notificationId: existing.id,
      deliveryIds: existingDeliveries.map((d) => d.id),
      skipped: true,
      reason: 'IDEMPOTENT_REPLAY',
    };
  }

  const [definition] = await db
    .select()
    .from(notificationDefinitions)
    .where(
      and(
        eq(notificationDefinitions.tenantId, input.tenantId),
        eq(notificationDefinitions.eventCode, input.eventCode),
        eq(notificationDefinitions.status, 'PUBLISHED'),
      ),
    )
    .limit(1);

  if (!definition) {
    return {
      notificationId: null,
      deliveryIds: [],
      skipped: true,
      reason: 'NO_PUBLISHED_DEFINITION',
    };
  }

  const [defVersion] = await db
    .select()
    .from(notificationDefinitionVersions)
    .where(
      and(
        eq(notificationDefinitionVersions.definitionId, definition.id),
        eq(notificationDefinitionVersions.status, 'PUBLISHED'),
      ),
    )
    .orderBy(desc(notificationDefinitionVersions.versionNumber))
    .limit(1);

  if (!defVersion) {
    return {
      notificationId: null,
      deliveryIds: [],
      skipped: true,
      reason: 'NO_PUBLISHED_DEFINITION_VERSION',
    };
  }

  const config = (defVersion.config ?? {}) as NotificationDefinitionConfig;
  const channels = config.channels?.length ? config.channels : (['IN_APP'] as const);
  const templateCode = config.templateCode || definition.code;
  const recipientSpecs = config.recipients?.length
    ? config.recipients
    : [{ type: 'RESOURCE_OWNER' as RecipientType }];

  const locale = resolveNotificationLocale({
    requested: input.locale,
    userPreferred: input.userPreferredLocale,
    tenantDefault: input.tenantDefaultLocale,
  });

  const contextSnapshot: Record<string, unknown> = {
    ...(input.context ?? {}),
    isMandatory: definition.isMandatory,
    route: {
      key: config.routeKey,
      params: config.routeParams ?? {
        resourceType: input.resourceType,
        resourceId: input.resourceId,
      },
    },
    notification: {
      eventCode: input.eventCode,
      ...((input.context?.notification as object) ?? {}),
    },
  };

  const brandSnapshot = flattenBrand(input.brandSnapshot ?? {});

  const [created] = await db
    .insert(notifications)
    .values({
      tenantId: input.tenantId,
      definitionId: definition.id,
      definitionVersionId: defVersion.id,
      eventCode: input.eventCode,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      priority: definition.priority,
      locale,
      contextSnapshot,
      brandSnapshot,
      idempotencyKey: input.idempotencyKey,
      status: 'CREATED',
      createdBy: input.createdBy ?? null,
    })
    .onConflictDoNothing()
    .returning();

  // Race: another writer won
  if (!created) {
    const [again] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.tenantId, input.tenantId),
          eq(notifications.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);
    if (again) {
      const existingDeliveries = await db
        .select({ id: notificationDeliveries.id })
        .from(notificationDeliveries)
        .where(eq(notificationDeliveries.notificationId, again.id));
      return {
        notificationId: again.id,
        deliveryIds: existingDeliveries.map((d) => d.id),
        skipped: true,
        reason: 'IDEMPOTENT_RACE',
      };
    }
    throw new Error('NOTIFICATION_CREATE_FAILED');
  }

  const resolver = input.recipientResolver ?? createDefaultRecipientResolver();
  const resolved: ResolvedRecipient[] = [];
  for (const spec of recipientSpecs) {
    const batch = await resolver.resolve({
      tenantId: input.tenantId,
      type: spec.type,
      roleCode: spec.roleCode,
      context: contextSnapshot,
    });
    resolved.push(...batch);
  }

  // Deduplicate by userId|address|channel later
  const deliveryIds: string[] = [];
  const availableAt =
    input.scheduledAt && input.scheduledAt.getTime() > Date.now()
      ? input.scheduledAt
      : new Date();

  for (const channel of channels) {
    const template = await loadPublishedTemplate(db, {
      tenantId: input.tenantId,
      code: templateCode,
      channel,
      locale,
    });

    for (const recipient of resolved) {
      if (channel === 'IN_APP' && !recipient.userId) continue;
      if (channel === 'EMAIL' && !recipient.address && !recipient.userId) continue;

      const address =
        recipient.address ??
        (typeof contextSnapshot.userEmail === 'string' ? contextSnapshot.userEmail : undefined) ??
        (recipient.userId
          ? ((contextSnapshot.userEmails as Record<string, string> | undefined)?.[recipient.userId] ??
            undefined)
          : undefined);

      // For email without address, try context maps
      const emailAddress =
        channel === 'EMAIL'
          ? address ??
            (typeof contextSnapshot.ownerUserEmail === 'string'
              ? contextSnapshot.ownerUserEmail
              : undefined) ??
            (typeof contextSnapshot.assignedUserEmail === 'string'
              ? contextSnapshot.assignedUserEmail
              : undefined) ??
            (typeof contextSnapshot.customerEmail === 'string'
              ? contextSnapshot.customerEmail
              : undefined)
          : address;

      if (channel === 'EMAIL' && !emailAddress) continue;

      const deliveryKey = [
        created.id,
        channel,
        recipient.type,
        recipient.userId ?? '',
        emailAddress ?? '',
      ].join(':');

      try {
        const [delivery] = await db
          .insert(notificationDeliveries)
          .values({
            tenantId: input.tenantId,
            notificationId: created.id,
            channel,
            provider: channel === 'IN_APP' ? 'in_app' : 'console',
            recipientType: recipient.type,
            recipientUserId: recipient.userId ?? null,
            recipientAddress: channel === 'EMAIL' ? emailAddress ?? null : emailAddress ?? null,
            templateId: template?.templateId ?? null,
            templateVersionId: template?.versionId ?? null,
            locale: template?.locale ?? locale,
            status: 'PENDING',
            availableAt,
            scheduledAt: input.scheduledAt ?? null,
            idempotencyKey: deliveryKey,
            metadata: {},
          })
          .onConflictDoNothing()
          .returning();
        if (delivery) deliveryIds.push(delivery.id);
      } catch {
        // unique violation → skip duplicate
      }
    }
  }

  return {
    notificationId: created.id,
    deliveryIds,
    skipped: false,
  };
}

async function loadPublishedTemplate(
  db: Database,
  args: { tenantId: string; code: string; channel: string; locale: string },
): Promise<{ templateId: string; versionId: string; locale: string } | null> {
  const [template] = await db
    .select()
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.tenantId, args.tenantId),
        eq(notificationTemplates.code, args.code),
        eq(notificationTemplates.channel, args.channel as never),
        eq(notificationTemplates.status, 'PUBLISHED'),
      ),
    )
    .limit(1);
  if (!template) return null;

  const versions = await db
    .select()
    .from(notificationTemplateVersions)
    .where(
      and(
        eq(notificationTemplateVersions.templateId, template.id),
        eq(notificationTemplateVersions.status, 'PUBLISHED'),
      ),
    );

  const picked = pickLocaleVariant(versions, args.locale);
  if (!picked) return null;
  return { templateId: template.id, versionId: picked.id, locale: picked.locale };
}

function flattenBrand(brand: Record<string, unknown>): Record<string, unknown> {
  const nested = (brand.brand as Record<string, unknown> | undefined) ?? brand;
  return {
    companyName: nested.companyName ?? brand['brand.companyName'],
    logoUrl: nested.logoUrl ?? brand['brand.logoUrl'],
    primaryColor: nested.primaryColor ?? brand['brand.primaryColor'],
    secondaryColor: nested.secondaryColor ?? brand['brand.secondaryColor'],
    footer: nested.footer ?? brand['brand.footer'],
    supportContact: nested.supportContact ?? brand['brand.supportContact'] ?? nested.contact,
    legalText: nested.legalText ?? brand['brand.legalText'],
    brand: {
      companyName: nested.companyName,
      logoUrl: nested.logoUrl,
      primaryColor: nested.primaryColor,
      secondaryColor: nested.secondaryColor,
      footer: nested.footer,
      supportContact: nested.supportContact ?? nested.contact,
      legalText: nested.legalText,
    },
    'brand.companyName': nested.companyName,
    'brand.logoUrl': nested.logoUrl,
    'brand.primaryColor': nested.primaryColor,
    'brand.footer': nested.footer,
    'brand.supportContact': nested.supportContact ?? nested.contact,
    'brand.legalText': nested.legalText,
    ...brand,
  };
}

/** Map workflow emitter events → configurable event codes. */
export function mapWorkflowNotificationEventCode(
  type: string,
): string | null {
  switch (type) {
    case 'WorkflowTaskCreated':
      return 'WORKFLOW_TASK_CREATED';
    case 'WorkflowTaskAssigned':
      return 'WORKFLOW_TASK_ASSIGNED';
    case 'WorkflowTaskDue':
      return 'WORKFLOW_TASK_DUE';
    case 'WorkflowApproved':
    case 'WorkflowCompleted':
      return 'WORKFLOW_APPROVED';
    case 'WorkflowRejected':
      return 'WORKFLOW_REJECTED';
    case 'WorkflowReworked':
      return 'WORKFLOW_REWORKED';
    case 'WorkflowCancelled':
      return 'WORKFLOW_CANCELLED';
    default:
      return null;
  }
}
