import { Inject, Injectable, OnModuleInit, Optional, forwardRef } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  canTransitionConfigStatus,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
} from '@insuranex/config-engine';
import {
  NOTIFICATION_VARIABLE_REGISTRY,
  createDefaultRecipientResolver,
  interpolateNotificationTemplate,
  mapWorkflowNotificationEventCode,
  publishNotificationEvent,
  renderBrandedEmailHtml,
  resolveNotificationLocale,
  resolveSafeNotificationRoute,
  validateNotificationTemplateContent,
  type NotificationRecipientResolver,
} from '@insuranex/notification-engine';
import {
  notificationDefinitionVersions,
  notificationDefinitions,
  notificationDeliveries,
  notificationInApp,
  notificationPreferences,
  notificationTemplateVersions,
  notificationTemplates,
  notifications,
  tenantExperience,
  tenants,
  users,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import { createHash } from 'node:crypto';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { WorkflowsService } from '../workflows/workflows.service';
import type {
  CreateDefinitionDto,
  CreateDefinitionVersionDto,
  CreateTemplateDto,
  CreateTemplateVersionDto,
  PatchPreferencesDto,
  PreviewTemplateDto,
  PublishEventDto,
  UpdateDefinitionDto,
  UpdateTemplateDto,
  UpdateTemplateVersionDto,
} from './notifications.dto';

@Injectable()
export class NotificationsService implements OnModuleInit {
  readonly recipients: NotificationRecipientResolver = createDefaultRecipientResolver();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    @Optional()
    @Inject(forwardRef(() => WorkflowsService))
    private readonly workflows?: WorkflowsService,
  ) {}

  onModuleInit() {
    if (this.workflows) {
      this.workflows.setNotificationEmitter(async (event) => {
        const eventCode = mapWorkflowNotificationEventCode(event.type);
        if (!eventCode) return;
        const brand = await this.loadBrandSnapshot(event.tenantId);
        const assignedUserId =
          typeof event.payload?.assignedUserId === 'string'
            ? event.payload.assignedUserId
            : undefined;
        let assignedUserEmail: string | undefined;
        if (assignedUserId) {
          const [u] = await this.db
            .select({ email: users.email })
            .from(users)
            .where(eq(users.id, assignedUserId))
            .limit(1);
          assignedUserEmail = u?.email;
        }
        await publishNotificationEvent(this.db, {
          tenantId: event.tenantId,
          eventCode,
          resourceType: event.resourceType,
          resourceId: event.resourceId,
          idempotencyKey: `${eventCode}:${event.taskId ?? event.workflowInstanceId}:${event.type}`,
          brandSnapshot: brand,
          context: {
            assignedUserId,
            assignedUserEmail,
            ownerUserId: event.payload?.ownerUserId,
            ownerUserEmail: event.payload?.ownerUserEmail,
            roleUserIds: event.payload?.roleUserIds,
            workflow: {
              instanceId: event.workflowInstanceId,
              taskId: event.taskId,
              resourceType: event.resourceType,
            },
            notification: {
              title: eventCode.replace(/_/g, ' '),
              message: `${eventCode} for ${event.resourceType}`,
              eventCode,
            },
            action: { label: 'Open', routeKey: 'workflow.instance' },
            ...((event.payload as object) ?? {}),
          },
          recipientResolver: this.recipients,
        });
      });
    }
  }

  // ── Definitions ───────────────────────────────────────────

  async listDefinitions(eventCode?: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const where = eventCode
      ? and(
          eq(notificationDefinitions.tenantId, tenantId),
          eq(notificationDefinitions.eventCode, eventCode),
        )
      : eq(notificationDefinitions.tenantId, tenantId);
    const items = await this.db
      .select()
      .from(notificationDefinitions)
      .where(where)
      .orderBy(asc(notificationDefinitions.eventCode));
    return { items };
  }

  async createDefinition(dto: CreateDefinitionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(notificationDefinitions)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
        eventCode: dto.eventCode,
        priority: dto.priority ?? 'NORMAL',
        isMandatory: dto.isMandatory ?? false,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'NOTIFICATION_DEFINITION_CREATED',
      resourceType: 'NOTIFICATION_DEFINITION',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code, eventCode: dto.eventCode },
    });
    return row!;
  }

  async getDefinition(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    const versions = await this.db
      .select()
      .from(notificationDefinitionVersions)
      .where(eq(notificationDefinitionVersions.definitionId, id))
      .orderBy(desc(notificationDefinitionVersions.versionNumber));
    return { ...def, versions };
  }

  async updateDefinition(id: string, dto: UpdateDefinitionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    if (def.isSystem) {
      throw new AppError('NOTIFICATION_TENANT_ACCESS_DENIED', 'Platform-owned definitions cannot be mutated directly', 403, undefined, 'error.forbidden');
    }
    const [row] = await this.db
      .update(notificationDefinitions)
      .set({
        name: dto.name ?? def.name,
        description: dto.description === undefined ? def.description : dto.description,
        priority: dto.priority ?? def.priority,
        isMandatory: dto.isMandatory ?? def.isMandatory,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(notificationDefinitions.id, id), eq(notificationDefinitions.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'NOTIFICATION_DEFINITION_UPDATED',
      resourceType: 'NOTIFICATION_DEFINITION',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row!;
  }

  async createDefinitionVersion(id: string, dto: CreateDefinitionVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    const next = def.currentVersionNumber + 1;
    const checksum = createHash('sha256').update(JSON.stringify(dto.config)).digest('hex');
    const [version] = await this.db
      .insert(notificationDefinitionVersions)
      .values({
        tenantId,
        definitionId: id,
        versionNumber: next,
        status: 'DRAFT',
        config: dto.config,
        checksum,
        createdBy: userId,
      })
      .returning();
    await this.db
      .update(notificationDefinitions)
      .set({ currentVersionNumber: next, updatedBy: userId, updatedAt: new Date() })
      .where(eq(notificationDefinitions.id, id));
    return version!;
  }

  async validateDefinitionVersion(id: string, versionId: string) {
    return this.transitionDefinitionVersion(id, versionId, 'VALIDATED');
  }

  async publishDefinitionVersion(id: string, versionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    const version = await this.requireDefinitionVersion(tenantId, id, versionId);
    if (isPublishedLocked(version.status as ConfigStatus)) {
      throw new AppError('NOTIFICATION_ALREADY_SENT', 'Version already published', 409, undefined, 'error.conflict');
    }
    await this.advanceStatusToApproved(version.status as ConfigStatus, async (status) => {
      await this.db
        .update(notificationDefinitionVersions)
        .set({ status: status as never, updatedAt: new Date() })
        .where(eq(notificationDefinitionVersions.id, versionId));
    });

    await this.db.transaction(async (tx) => {
      await tx
        .update(notificationDefinitionVersions)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(notificationDefinitionVersions.definitionId, id),
            eq(notificationDefinitionVersions.status, 'PUBLISHED'),
          ),
        );
      await tx
        .update(notificationDefinitionVersions)
        .set({
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedBy: userId,
          updatedAt: new Date(),
        })
        .where(eq(notificationDefinitionVersions.id, versionId));
      await tx
        .update(notificationDefinitions)
        .set({ status: 'PUBLISHED', updatedBy: userId, updatedAt: new Date() })
        .where(eq(notificationDefinitions.id, id));
    });
    await this.audit.write({
      action: 'NOTIFICATION_DEFINITION_UPDATED',
      resourceType: 'NOTIFICATION_DEFINITION',
      resourceId: def.id,
      result: 'SUCCESS',
      metadata: { publishedVersionId: versionId },
    });
    return this.getDefinition(id);
  }

  private async transitionDefinitionVersion(
    id: string,
    versionId: string,
    to: ConfigStatus,
  ) {
    const { tenantId } = RequestContext.requirePrincipal();
    const version = await this.requireDefinitionVersion(tenantId, id, versionId);
    assertConfigStatusTransition(version.status as ConfigStatus, to);
    const [row] = await this.db
      .update(notificationDefinitionVersions)
      .set({ status: to as never, updatedAt: new Date() })
      .where(eq(notificationDefinitionVersions.id, versionId))
      .returning();
    return row!;
  }

  // ── Templates ─────────────────────────────────────────────

  async listTemplates(channel?: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const where = channel
      ? and(
          eq(notificationTemplates.tenantId, tenantId),
          eq(notificationTemplates.channel, channel as never),
        )
      : eq(notificationTemplates.tenantId, tenantId);
    const items = await this.db
      .select()
      .from(notificationTemplates)
      .where(where)
      .orderBy(asc(notificationTemplates.code));
    return { items };
  }

  async listVariables() {
    return { items: NOTIFICATION_VARIABLE_REGISTRY };
  }

  async createTemplate(dto: CreateTemplateDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(notificationTemplates)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        channel: dto.channel,
        description: dto.description ?? null,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'NOTIFICATION_TEMPLATE_CREATED',
      resourceType: 'NOTIFICATION_TEMPLATE',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code, channel: dto.channel },
    });
    return row!;
  }

  async getTemplate(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const versions = await this.db
      .select()
      .from(notificationTemplateVersions)
      .where(eq(notificationTemplateVersions.templateId, id))
      .orderBy(desc(notificationTemplateVersions.versionNumber), asc(notificationTemplateVersions.locale));
    return { ...template, versions };
  }

  async updateTemplate(id: string, dto: UpdateTemplateDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    if (template.isSystem) {
      throw new AppError('NOTIFICATION_TENANT_ACCESS_DENIED', 'Platform-owned templates cannot be mutated directly', 403, undefined, 'error.forbidden');
    }
    const [row] = await this.db
      .update(notificationTemplates)
      .set({
        name: dto.name ?? template.name,
        description: dto.description === undefined ? template.description : dto.description,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(notificationTemplates.id, id), eq(notificationTemplates.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'NOTIFICATION_TEMPLATE_UPDATED',
      resourceType: 'NOTIFICATION_TEMPLATE',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row!;
  }

  async createTemplateVersion(id: string, dto: CreateTemplateVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const validation = validateNotificationTemplateContent({
      channel: template.channel,
      subject: dto.subject,
      bodyText: dto.bodyText,
      bodyHtml: dto.bodyHtml,
      title: dto.title,
    });
    if (!validation.valid) {
      throw new AppError('NOTIFICATION_VARIABLE_NOT_ALLOWED', validation.errors.join('; '), 400, validation, 'error.validation');
    }
    const versionNumber = dto.versionNumber ?? template.currentVersionNumber + 1;
    const checksum = createHash('sha256')
      .update([dto.locale, dto.subject, dto.bodyText, dto.bodyHtml, dto.title].join('|'))
      .digest('hex');
    const [version] = await this.db
      .insert(notificationTemplateVersions)
      .values({
        tenantId,
        templateId: id,
        versionNumber,
        status: 'DRAFT',
        locale: dto.locale ?? 'en-US',
        subject: dto.subject ?? null,
        bodyText: dto.bodyText ?? null,
        bodyHtml: dto.bodyHtml ?? null,
        title: dto.title ?? null,
        checksum,
        createdBy: userId,
      })
      .returning();
    if (versionNumber > template.currentVersionNumber) {
      await this.db
        .update(notificationTemplates)
        .set({ currentVersionNumber: versionNumber, updatedBy: userId, updatedAt: new Date() })
        .where(eq(notificationTemplates.id, id));
    }
    return version!;
  }

  async updateTemplateVersion(id: string, versionId: string, dto: UpdateTemplateVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const version = await this.requireTemplateVersion(tenantId, id, versionId);
    if (!isMutableConfigStatus(version.status as ConfigStatus)) {
      throw new AppError('NOTIFICATION_TEMPLATE_NOT_PUBLISHED', 'Published template versions are immutable', 409, undefined, 'error.conflict');
    }
    const next = {
      subject: dto.subject === undefined ? version.subject : dto.subject,
      bodyText: dto.bodyText === undefined ? version.bodyText : dto.bodyText,
      bodyHtml: dto.bodyHtml === undefined ? version.bodyHtml : dto.bodyHtml,
      title: dto.title === undefined ? version.title : dto.title,
    };
    const validation = validateNotificationTemplateContent({
      channel: template.channel,
      ...next,
    });
    if (!validation.valid) {
      throw new AppError('NOTIFICATION_VARIABLE_NOT_ALLOWED', validation.errors.join('; '), 400, validation, 'error.validation');
    }
    const [row] = await this.db
      .update(notificationTemplateVersions)
      .set({ ...next, updatedAt: new Date() })
      .where(eq(notificationTemplateVersions.id, versionId))
      .returning();
    void userId;
    return row!;
  }

  async validateTemplateVersion(id: string, versionId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const version = await this.requireTemplateVersion(tenantId, id, versionId);
    const validation = validateNotificationTemplateContent({
      channel: template.channel,
      subject: version.subject,
      bodyText: version.bodyText,
      bodyHtml: version.bodyHtml,
      title: version.title,
    });
    if (!validation.valid) {
      throw new AppError('NOTIFICATION_VARIABLE_NOT_ALLOWED', validation.errors.join('; '), 400, validation, 'error.validation');
    }
    assertConfigStatusTransition(version.status as ConfigStatus, 'VALIDATED');
    const [row] = await this.db
      .update(notificationTemplateVersions)
      .set({ status: 'VALIDATED', updatedAt: new Date() })
      .where(eq(notificationTemplateVersions.id, versionId))
      .returning();
    return row!;
  }

  async publishTemplateVersion(id: string, versionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const version = await this.requireTemplateVersion(tenantId, id, versionId);
    if (isPublishedLocked(version.status as ConfigStatus)) {
      throw new AppError('NOTIFICATION_ALREADY_SENT', 'Published template versions are immutable', 409, undefined, 'error.conflict');
    }
    const validation = validateNotificationTemplateContent({
      channel: template.channel,
      subject: version.subject,
      bodyText: version.bodyText,
      bodyHtml: version.bodyHtml,
      title: version.title,
    });
    if (!validation.valid) {
      throw new AppError('NOTIFICATION_VARIABLE_NOT_ALLOWED', validation.errors.join('; '), 400, validation, 'error.validation');
    }

    await this.advanceStatusToApproved(version.status as ConfigStatus, async (status) => {
      await this.db
        .update(notificationTemplateVersions)
        .set({ status: status as never, updatedAt: new Date() })
        .where(eq(notificationTemplateVersions.id, versionId));
    });

    await this.db.transaction(async (tx) => {
      await tx
        .update(notificationTemplateVersions)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(notificationTemplateVersions.templateId, id),
            eq(notificationTemplateVersions.locale, version.locale),
            eq(notificationTemplateVersions.status, 'PUBLISHED'),
          ),
        );
      await tx
        .update(notificationTemplateVersions)
        .set({
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedBy: userId,
          updatedAt: new Date(),
        })
        .where(eq(notificationTemplateVersions.id, versionId));
      await tx
        .update(notificationTemplates)
        .set({ status: 'PUBLISHED', updatedBy: userId, updatedAt: new Date() })
        .where(eq(notificationTemplates.id, id));
    });

    await this.audit.write({
      action: 'NOTIFICATION_TEMPLATE_PUBLISHED',
      resourceType: 'NOTIFICATION_TEMPLATE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { versionId, locale: version.locale },
    });
    return this.getTemplate(id);
  }

  /** PUBLISH permission may advance DRAFT → … → APPROVED, then caller sets PUBLISHED. */
  private async advanceStatusToApproved(
    from: ConfigStatus,
    apply: (status: ConfigStatus) => Promise<void>,
  ) {
    const path: ConfigStatus[] = ['VALIDATED', 'UAT', 'APPROVED'];
    let current = from;
    for (const next of path) {
      if (current === 'APPROVED') break;
      if (current === next) continue;
      if (!canTransitionConfigStatus(current, next)) continue;
      await apply(next);
      current = next;
    }
    if (current !== 'APPROVED') {
      // Force walk if intermediate states were skipped (e.g. DRAFT→VALIDATED only)
      for (const next of path) {
        if (current === 'APPROVED') break;
        if (canTransitionConfigStatus(current, next)) {
          await apply(next);
          current = next;
        }
      }
    }
    if (current !== 'APPROVED') {
      throw new AppError('NOTIFICATION_TEMPLATE_NOT_PUBLISHED', `Cannot publish from status ${from}`, 409, undefined, 'error.conflict');
    }
    assertConfigStatusTransition('APPROVED', 'PUBLISHED');
  }

  async previewTemplate(id: string, dto: PreviewTemplateDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const locale = resolveNotificationLocale({ requested: dto.locale });
    const versions = await this.db
      .select()
      .from(notificationTemplateVersions)
      .where(eq(notificationTemplateVersions.templateId, id));
    const version =
      versions.find((v) => v.locale === locale && v.status === 'PUBLISHED') ??
      versions.find((v) => v.locale === locale) ??
      versions.find((v) => v.locale === 'en-US') ??
      versions[0];
    if (!version) {
      throw new AppError('NOTIFICATION_TEMPLATE_NOT_FOUND', 'Not found', 404, undefined, 'error.not_found');
    }
    const brand = await this.loadBrandSnapshot(tenantId);
    const context = {
      ...brand,
      customer: { firstName: 'Ada', lastName: 'Lovelace', name: 'Ada Lovelace', email: 'ada@example.com' },
      user: { firstName: 'Ada', lastName: 'Lovelace', displayName: 'Ada Lovelace', email: 'ada@example.com' },
      policy: {
        policyNumber: 'POL-DEMO-001',
        premium: '100000',
        currencyCode: 'USD',
        status: 'ISSUED',
        startDate: '2026-01-01',
        endDate: '2027-01-01',
      },
      quote: { quoteNumber: 'Q-DEMO-001', premium: '100000', currencyCode: 'USD', status: 'SUBMITTED' },
      claim: { claimNumber: 'CLM-DEMO-001', status: 'REGISTERED', lossDate: '2026-03-01' },
      producer: { name: 'Demo Producer', code: 'PR-01' },
      tenant: brand.tenant ?? { name: 'Demo', code: 'DEMO' },
      notification: { title: 'Preview', message: 'Preview message', eventCode: 'PREVIEW' },
      action: { label: 'Open', routeKey: 'notification.center' },
      ...(dto.sampleContext ?? {}),
    };
    const subject = interpolateNotificationTemplate(version.subject ?? '', context, { html: false });
    const title = interpolateNotificationTemplate(version.title ?? subject ?? 'Preview', context, {
      html: false,
    });
    const bodyText = interpolateNotificationTemplate(version.bodyText ?? '', context, { html: false });
    const bodyHtmlInner = version.bodyHtml
      ? interpolateNotificationTemplate(version.bodyHtml, context, { html: true })
      : bodyText.replace(/\n/g, '<br/>');
    const html =
      template.channel === 'EMAIL'
        ? renderBrandedEmailHtml({
            title,
            bodyHtml: bodyHtmlInner || `<p>${bodyText}</p>`,
            brand: {
              companyName: String((brand.brand as { companyName?: string })?.companyName ?? ''),
              logoUrl: String((brand.brand as { logoUrl?: string })?.logoUrl ?? ''),
              primaryColor: String((brand.brand as { primaryColor?: string })?.primaryColor ?? '#0f766e'),
              footer: String((brand.brand as { footer?: string })?.footer ?? ''),
              supportContact: String((brand.brand as { supportContact?: string })?.supportContact ?? ''),
              legalText: String((brand.brand as { legalText?: string })?.legalText ?? ''),
            },
          })
        : bodyHtmlInner;
    return {
      preview: true,
      channel: template.channel,
      locale: version.locale,
      subject,
      title,
      bodyText,
      html,
      templateVersionId: version.id,
    };
  }

  // ── Publish / Deliveries ──────────────────────────────────

  async publishEvent(dto: PublishEventDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    // Never trust client tenant — always from principal
    const brand = await this.loadBrandSnapshot(tenantId);
    const result = await publishNotificationEvent(this.db, {
      tenantId,
      eventCode: dto.eventCode,
      resourceType: dto.resourceType,
      resourceId: dto.resourceId,
      context: dto.context,
      brandSnapshot: brand,
      idempotencyKey: dto.idempotencyKey,
      locale: dto.locale,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      createdBy: userId,
      recipientResolver: this.recipients,
    });
    if (result.notificationId) {
      await this.audit.write({
        action: 'NOTIFICATION_CREATED',
        resourceType: 'NOTIFICATION',
        resourceId: result.notificationId,
        result: 'SUCCESS',
        metadata: { eventCode: dto.eventCode, skipped: result.skipped },
      });
    }
    return result;
  }

  /** Internal publish used by other modules (no HTTP principal required if tenant known). */
  async publishInternal(args: {
    tenantId: string;
    eventCode: string;
    resourceType: string;
    resourceId: string;
    context?: Record<string, unknown>;
    idempotencyKey: string;
    createdBy?: string | null;
    locale?: string | null;
  }) {
    const brand = await this.loadBrandSnapshot(args.tenantId);
    return publishNotificationEvent(this.db, {
      ...args,
      brandSnapshot: brand,
      recipientResolver: this.recipients,
    });
  }

  async listDeliveries(query?: {
    page?: string | number;
    pageSize?: string | number;
    status?: string;
    channel?: string;
    eventCode?: string;
  }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(notificationDeliveries.tenantId, tenantId)];
    if (query?.status) filters.push(eq(notificationDeliveries.status, query.status as never));
    if (query?.channel) filters.push(eq(notificationDeliveries.channel, query.channel as never));

    const where = and(...filters);
    const [totalRow] = await this.db
      .select({ value: count() })
      .from(notificationDeliveries)
      .where(where);
    const items = await this.db
      .select({
        delivery: notificationDeliveries,
        eventCode: notifications.eventCode,
        resourceType: notifications.resourceType,
        resourceId: notifications.resourceId,
      })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .where(
        query?.eventCode
          ? and(where, eq(notifications.eventCode, query.eventCode))
          : where,
      )
      .orderBy(desc(notificationDeliveries.createdAt))
      .limit(pageSize)
      .offset(offset);

    return {
      items: items.map((r) => ({
        ...r.delivery,
        eventCode: r.eventCode,
        resourceType: r.resourceType,
        resourceId: r.resourceId,
      })),
      meta: buildPageMeta(page, pageSize, Number(totalRow?.value ?? 0)),
    };
  }

  async getDelivery(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select({
        delivery: notificationDeliveries,
        notification: notifications,
      })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .where(
        and(eq(notificationDeliveries.id, id), eq(notificationDeliveries.tenantId, tenantId)),
      )
      .limit(1);
    if (!row) {
      throw new AppError('NOTIFICATION_TENANT_ACCESS_DENIED', 'Not found', 404, undefined, 'error.not_found');
    }
    return { ...row.delivery, notification: row.notification };
  }

  async retryDelivery(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const delivery = await this.getDelivery(id);
    if (delivery.status === 'SENT' || delivery.status === 'DELIVERED') {
      throw new AppError('NOTIFICATION_ALREADY_SENT', 'Already sent', 409, undefined, 'error.conflict');
    }
    const [row] = await this.db
      .update(notificationDeliveries)
      .set({
        status: 'RETRY',
        availableAt: new Date(),
        lastError: null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(notificationDeliveries.id, id), eq(notificationDeliveries.tenantId, tenantId)),
      )
      .returning();
    await this.audit.write({
      action: 'NOTIFICATION_RETRIED',
      resourceType: 'NOTIFICATION_DELIVERY',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row!;
  }

  async dashboard() {
    const { tenantId } = RequestContext.requirePrincipal();
    const rows = await this.db
      .select({
        status: notificationDeliveries.status,
        value: count(),
      })
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.tenantId, tenantId))
      .groupBy(notificationDeliveries.status);
    const byStatus: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      byStatus[r.status] = Number(r.value);
      total += Number(r.value);
    }
    return {
      total,
      pending: byStatus.PENDING ?? 0,
      processing: byStatus.PROCESSING ?? 0,
      sent: byStatus.SENT ?? 0,
      delivered: byStatus.DELIVERED ?? 0,
      failed: byStatus.FAILED ?? 0,
      retry: byStatus.RETRY ?? 0,
      cancelled: byStatus.CANCELLED ?? 0,
    };
  }

  // ── In-app / me ───────────────────────────────────────────

  async listMyNotifications(query?: {
    page?: string | number;
    pageSize?: string | number;
    unread?: string;
  }) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [
      eq(notificationInApp.tenantId, tenantId),
      eq(notificationInApp.recipientUserId, userId),
    ];
    if (query?.unread === 'true') filters.push(isNull(notificationInApp.readAt));

    const where = and(...filters);
    const [totalRow] = await this.db
      .select({ value: count() })
      .from(notificationInApp)
      .where(where);
    const [unreadRow] = await this.db
      .select({ value: count() })
      .from(notificationInApp)
      .where(
        and(
          eq(notificationInApp.tenantId, tenantId),
          eq(notificationInApp.recipientUserId, userId),
          isNull(notificationInApp.readAt),
        ),
      );
    const items = await this.db
      .select()
      .from(notificationInApp)
      .where(where)
      .orderBy(desc(notificationInApp.createdAt))
      .limit(pageSize)
      .offset(offset);

    return {
      items: items.map((n) => ({
        ...n,
        href: resolveSafeNotificationRoute(n.routeKey, (n.routeParams ?? {}) as Record<string, string>),
      })),
      unreadCount: Number(unreadRow?.value ?? 0),
      meta: buildPageMeta(page, pageSize, Number(totalRow?.value ?? 0)),
    };
  }

  async markRead(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .update(notificationInApp)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notificationInApp.id, id),
          eq(notificationInApp.tenantId, tenantId),
          eq(notificationInApp.recipientUserId, userId),
        ),
      )
      .returning();
    if (!row) {
      throw new AppError('NOTIFICATION_TENANT_ACCESS_DENIED', 'Not found', 404, undefined, 'error.not_found');
    }
    return row;
  }

  async markAllRead() {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.db
      .update(notificationInApp)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notificationInApp.tenantId, tenantId),
          eq(notificationInApp.recipientUserId, userId),
          isNull(notificationInApp.readAt),
        ),
      );
    return { ok: true };
  }

  async getMyPreferences() {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.tenantId, tenantId),
          eq(notificationPreferences.userId, userId),
        ),
      );
    return { items };
  }

  async patchMyPreferences(dto: PatchPreferencesDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    for (const pref of dto.preferences) {
      await this.db
        .insert(notificationPreferences)
        .values({
          tenantId,
          userId,
          eventCode: pref.eventCode,
          channel: pref.channel,
          enabled: pref.enabled,
        })
        .onConflictDoUpdate({
          target: [
            notificationPreferences.tenantId,
            notificationPreferences.userId,
            notificationPreferences.eventCode,
            notificationPreferences.channel,
          ],
          set: { enabled: pref.enabled, updatedAt: new Date() },
        });
    }
    await this.audit.write({
      action: 'PREFERENCE_UPDATED',
      resourceType: 'NOTIFICATION_PREFERENCE',
      resourceId: userId,
      result: 'SUCCESS',
    });
    return this.getMyPreferences();
  }

  // ── helpers ───────────────────────────────────────────────

  async loadBrandSnapshot(tenantId: string): Promise<Record<string, unknown>> {
    const [tenant] = await this.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    const [exp] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenantId))
      .limit(1);
    const theme = (exp?.theme ?? {}) as Record<string, unknown>;
    const colors = (theme.colors ?? {}) as Record<string, unknown>;
    const branding = (theme.branding ?? {}) as Record<string, unknown>;
    return {
      tenant: { name: tenant?.name, code: tenant?.code },
      brand: {
        companyName: tenant?.name,
        logoUrl: branding.logoUrl ?? null,
        primaryColor: colors.primary ?? '#0f766e',
        secondaryColor: colors.secondary ?? null,
        footer: `${tenant?.name ?? 'InsuraNex'} — confidential`,
        supportContact: 'support@insuranex.local',
        legalText: 'This message may contain confidential information.',
      },
    };
  }

  private async requireDefinition(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(notificationDefinitions)
      .where(and(eq(notificationDefinitions.id, id), eq(notificationDefinitions.tenantId, tenantId)))
      .limit(1);
    if (!row) {
      throw new AppError('NOTIFICATION_DEFINITION_NOT_FOUND', 'Not found', 404, undefined, 'error.not_found');
    }
    return row;
  }

  private async requireDefinitionVersion(tenantId: string, definitionId: string, versionId: string) {
    const [row] = await this.db
      .select()
      .from(notificationDefinitionVersions)
      .where(
        and(
          eq(notificationDefinitionVersions.id, versionId),
          eq(notificationDefinitionVersions.definitionId, definitionId),
          eq(notificationDefinitionVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) {
      throw new AppError('NOTIFICATION_DEFINITION_NOT_FOUND', 'Not found', 404, undefined, 'error.not_found');
    }
    return row;
  }

  private async requireTemplate(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(notificationTemplates)
      .where(and(eq(notificationTemplates.id, id), eq(notificationTemplates.tenantId, tenantId)))
      .limit(1);
    if (!row) {
      throw new AppError('NOTIFICATION_TEMPLATE_NOT_FOUND', 'Not found', 404, undefined, 'error.not_found');
    }
    return row;
  }

  private async requireTemplateVersion(tenantId: string, templateId: string, versionId: string) {
    const [row] = await this.db
      .select()
      .from(notificationTemplateVersions)
      .where(
        and(
          eq(notificationTemplateVersions.id, versionId),
          eq(notificationTemplateVersions.templateId, templateId),
          eq(notificationTemplateVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) {
      throw new AppError('NOTIFICATION_TEMPLATE_NOT_FOUND', 'Not found', 404, undefined, 'error.not_found');
    }
    return row;
  }
}
