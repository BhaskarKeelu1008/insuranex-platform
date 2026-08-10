/**
 * Phase 19 — Tenant onboarding & SaaS administration schema.
 * Orchestration only — does not duplicate IAM / Experience / Product engines.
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

export const onboardingConfigStatusEnum = pgEnum('onboarding_config_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const onboardingInstanceStatusEnum = pgEnum('onboarding_instance_status', [
  'NOT_STARTED',
  'IN_PROGRESS',
  'BLOCKED',
  'READY',
  'COMPLETED',
  'CANCELLED',
]);

export const onboardingStepStatusEnum = pgEnum('onboarding_step_status', [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
  'BLOCKED',
  'SKIPPED',
]);

export const tenantInvitationStatusEnum = pgEnum('tenant_invitation_status', [
  'PENDING',
  'ACCEPTED',
  'EXPIRED',
  'REVOKED',
]);

/** Platform-owned (tenant_id null) or tenant-customized onboarding templates. */
export const tenantOnboardingTemplates = pgTable(
  'tenant_onboarding_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    status: onboardingConfigStatusEnum('status').notNull().default('DRAFT'),
    isSystem: boolean('is_system').notNull().default(false),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tenant_onboarding_templates_code_uidx').on(table.code, table.tenantId),
    index('tenant_onboarding_templates_status_idx').on(table.status),
  ],
);

/**
 * Immutable published step graph:
 * { steps: [{ code, name, order, required, dependsOn[], category, setupRouteKey }] }
 */
export const tenantOnboardingTemplateVersions = pgTable(
  'tenant_onboarding_template_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => tenantOnboardingTemplates.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: onboardingConfigStatusEnum('status').notNull().default('DRAFT'),
    graph: jsonb('graph').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tenant_onboarding_tmpl_ver_uidx').on(table.templateId, table.versionNumber),
  ],
);

export const tenantOnboardings = pgTable(
  'tenant_onboardings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id').references(() => tenantOnboardingTemplates.id, {
      onDelete: 'set null',
    }),
    templateVersionId: uuid('template_version_id').references(
      () => tenantOnboardingTemplateVersions.id,
      { onDelete: 'set null' },
    ),
    status: onboardingInstanceStatusEnum('status').notNull().default('NOT_STARTED'),
    currentStepCode: text('current_step_code'),
    progressPercent: integer('progress_percent').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    versionNumber: integer('version_number').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tenant_onboardings_tenant_uidx').on(table.tenantId),
    index('tenant_onboardings_status_idx').on(table.status),
  ],
);

export const tenantOnboardingSteps = pgTable(
  'tenant_onboarding_steps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    onboardingId: uuid('onboarding_id')
      .notNull()
      .references(() => tenantOnboardings.id, { onDelete: 'cascade' }),
    stepCode: text('step_code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category'),
    sortOrder: integer('sort_order').notNull().default(0),
    required: boolean('required').notNull().default(true),
    status: onboardingStepStatusEnum('status').notNull().default('NOT_STARTED'),
    dependsOn: jsonb('depends_on').$type<string[]>().notNull().default([]),
    setupRouteKey: text('setup_route_key'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    skippedAt: timestamp('skipped_at', { withTimezone: true }),
    skippedBy: uuid('skipped_by').references(() => users.id, { onDelete: 'set null' }),
    skipReason: text('skip_reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tenant_onboarding_steps_uidx').on(table.onboardingId, table.stepCode),
    index('tenant_onboarding_steps_tenant_idx').on(table.tenantId, table.status),
  ],
);

export const tenantInvitations = pgTable(
  'tenant_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    roleCode: text('role_code').notNull().default('OPERATIONS_USER'),
    status: tenantInvitationStatusEnum('status').notNull().default('PENDING'),
    /** SHA-256 hash of invitation token — never store raw token. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedUserId: uuid('accepted_user_id').references(() => users.id, { onDelete: 'set null' }),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tenant_invitations_tenant_status_idx').on(table.tenantId, table.status),
    uniqueIndex('tenant_invitations_token_hash_uidx').on(table.tokenHash),
  ],
);

/** Configuration-only packages (no transactional / PII / secrets). */
export const tenantConfigurationPackages = pgTable(
  'tenant_configuration_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    packageVersion: text('package_version').notNull().default('1.0.0'),
    /** Controlled payload: configuration references only. */
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tenant_configuration_packages_tenant_idx').on(table.tenantId),
    uniqueIndex('tenant_configuration_packages_uidx').on(table.tenantId, table.code, table.createdAt),
  ],
);
