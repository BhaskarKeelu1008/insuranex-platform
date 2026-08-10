/**
 * Phase 18 — Generic Notification & Communication Engine schema.
 *
 * ADR 014: Dedicated notification_deliveries job table (NOT financial_events).
 * Historical deliveries pin templateVersionId + locale + experience/branding snapshot.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { tenants, users } from './iam';

export const notificationConfigStatusEnum = pgEnum('notification_config_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const notificationPriorityEnum = pgEnum('notification_priority', [
  'LOW',
  'NORMAL',
  'HIGH',
  'CRITICAL',
]);

export const notificationChannelEnum = pgEnum('notification_channel', [
  'IN_APP',
  'EMAIL',
  'SMS',
  'WHATSAPP',
  'PUSH',
]);

export const notificationDeliveryStatusEnum = pgEnum('notification_delivery_status', [
  'PENDING',
  'PROCESSING',
  'SENT',
  'DELIVERED',
  'FAILED',
  'RETRY',
  'CANCELLED',
]);

/** Event → channels/recipients configuration catalog. */
export const notificationDefinitions = pgTable(
  'notification_definitions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    eventCode: text('event_code').notNull(),
    status: notificationConfigStatusEnum('status').notNull().default('DRAFT'),
    priority: notificationPriorityEnum('priority').notNull().default('NORMAL'),
    isSystem: boolean('is_system').notNull().default(false),
    isMandatory: boolean('is_mandatory').notNull().default(false),
    clonedFromId: uuid('cloned_from_id'),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_definitions_tenant_code_uidx').on(table.tenantId, table.code),
    index('notification_definitions_tenant_event_idx').on(table.tenantId, table.eventCode),
  ],
);

/**
 * Immutable published mapping:
 * { channels: ['IN_APP','EMAIL'], recipients: [{type:'ASSIGNED_USER'}], templateCode, ... }
 */
export const notificationDefinitionVersions = pgTable(
  'notification_definition_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    definitionId: uuid('definition_id')
      .notNull()
      .references(() => notificationDefinitions.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: notificationConfigStatusEnum('status').notNull().default('DRAFT'),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_def_versions_uidx').on(table.definitionId, table.versionNumber),
    index('notification_def_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    description: text('description'),
    status: notificationConfigStatusEnum('status').notNull().default('DRAFT'),
    isSystem: boolean('is_system').notNull().default(false),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_templates_tenant_code_channel_uidx').on(
      table.tenantId,
      table.code,
      table.channel,
    ),
    index('notification_templates_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const notificationTemplateVersions = pgTable(
  'notification_template_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => notificationTemplates.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: notificationConfigStatusEnum('status').notNull().default('DRAFT'),
    locale: text('locale').notNull().default('en-US'),
    subject: text('subject'),
    bodyText: text('body_text'),
    bodyHtml: text('body_html'),
    title: text('title'),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_tmpl_versions_uidx').on(
      table.templateId,
      table.versionNumber,
      table.locale,
    ),
    index('notification_tmpl_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

/** Created notification instance from an event publish. */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    definitionId: uuid('definition_id').references(() => notificationDefinitions.id, {
      onDelete: 'set null',
    }),
    definitionVersionId: uuid('definition_version_id').references(
      () => notificationDefinitionVersions.id,
      { onDelete: 'set null' },
    ),
    eventCode: text('event_code').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: uuid('resource_id').notNull(),
    priority: notificationPriorityEnum('priority').notNull().default('NORMAL'),
    locale: text('locale').notNull().default('en-US'),
    contextSnapshot: jsonb('context_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    brandSnapshot: jsonb('brand_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    idempotencyKey: text('idempotency_key').notNull(),
    status: text('status').notNull().default('CREATED'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notifications_tenant_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('notifications_tenant_event_idx').on(table.tenantId, table.eventCode),
    index('notifications_tenant_resource_idx').on(
      table.tenantId,
      table.resourceType,
      table.resourceId,
    ),
    index('notifications_tenant_created_idx').on(table.tenantId, table.createdAt),
  ],
);

/** Durable per-channel delivery jobs (worker SKIP LOCKED). */
export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    channel: notificationChannelEnum('channel').notNull(),
    provider: text('provider').notNull().default('console'),
    recipientType: text('recipient_type').notNull(),
    recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
    recipientAddress: text('recipient_address'),
    templateId: uuid('template_id').references(() => notificationTemplates.id, {
      onDelete: 'set null',
    }),
    templateVersionId: uuid('template_version_id').references(() => notificationTemplateVersions.id, {
      onDelete: 'set null',
    }),
    locale: text('locale').notNull().default('en-US'),
    renderedSubject: text('rendered_subject'),
    renderedBody: text('rendered_body'),
    status: notificationDeliveryStatusEnum('status').notNull().default('PENDING'),
    attemptCount: integer('attempt_count').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedBy: text('locked_by'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    lastError: text('last_error'),
    providerMessageId: text('provider_message_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_deliveries_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('notification_deliveries_claim_idx').on(table.status, table.availableAt),
    index('notification_deliveries_tenant_status_idx').on(table.tenantId, table.status),
    index('notification_deliveries_notification_idx').on(table.notificationId),
    index('notification_deliveries_recipient_idx').on(table.tenantId, table.recipientUserId),
  ],
);

export const notificationInApp = pgTable(
  'notification_in_app',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    deliveryId: uuid('delivery_id').references(() => notificationDeliveries.id, {
      onDelete: 'set null',
    }),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    priority: notificationPriorityEnum('priority').notNull().default('NORMAL'),
    eventCode: text('event_code').notNull(),
    resourceType: text('resource_type'),
    resourceId: uuid('resource_id'),
    /** Safe internal route key, never arbitrary URLs. */
    routeKey: text('route_key'),
    routeParams: jsonb('route_params').$type<Record<string, string>>().notNull().default({}),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notification_in_app_recipient_idx').on(table.tenantId, table.recipientUserId, table.createdAt),
    index('notification_in_app_unread_idx').on(table.tenantId, table.recipientUserId, table.readAt),
  ],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventCode: text('event_code').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('notification_preferences_uidx').on(
      table.tenantId,
      table.userId,
      table.eventCode,
      table.channel,
    ),
  ],
);
