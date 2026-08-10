/**
 * Phase 17 — Generic configuration-driven Workflow Engine schema.
 *
 * Decision (ADR 013):
 * - Workflow versions store an immutable graph snapshot (states + transitions) in JSONB.
 * - Runtime tables: instances, tasks, history, delegations.
 * - Business domain status remains authoritative; workflow orchestrates process only.
 * - Do not misuse financial_events for workflow notifications.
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

import { tenants, users, roles } from './iam';
import { insuranceLobs, insuranceProducts } from './insurance';

export const workflowConfigStatusEnum = pgEnum('workflow_config_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const workflowInstanceStatusEnum = pgEnum('workflow_instance_status', [
  'RUNNING',
  'COMPLETED',
  'CANCELLED',
  'FAILED',
]);

export const workflowTaskStatusEnum = pgEnum('workflow_task_status', [
  'PENDING',
  'CLAIMED',
  'IN_PROGRESS',
  'APPROVED',
  'REJECTED',
  'REWORK',
  'CANCELLED',
  'COMPLETED',
  'EXPIRED',
  'ESCALATED',
]);

export const workflowAssignmentTypeEnum = pgEnum('workflow_assignment_type', [
  'USER',
  'ROLE',
  'GROUP',
  'MANAGER',
  'RESOURCE_OWNER',
  'DYNAMIC',
]);

export const workflowApprovalModeEnum = pgEnum('workflow_approval_mode', [
  'SINGLE',
  'ALL',
  'ANY',
  'N_OF_M',
]);

/** Tenant-scoped workflow definition (catalog). */
export const workflowDefinitions = pgTable(
  'workflow_definitions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    /** QUOTE | POLICY | ENDORSEMENT | CLAIM | SETTLEMENT | PAYMENT | ... */
    resourceType: text('resource_type').notNull(),
    status: workflowConfigStatusEnum('status').notNull().default('DRAFT'),
    isSystem: boolean('is_system').notNull().default(false),
    /** Optional clone source (platform/template definition id). */
    clonedFromId: uuid('cloned_from_id'),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('workflow_definitions_tenant_code_uidx').on(table.tenantId, table.code),
    index('workflow_definitions_tenant_resource_idx').on(table.tenantId, table.resourceType),
    index('workflow_definitions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

/**
 * Immutable published graph lives on the version row.
 * graph: { states, transitions, startStateCode, endStateCodes }
 */
export const workflowVersions = pgTable(
  'workflow_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    definitionId: uuid('definition_id')
      .notNull()
      .references(() => workflowDefinitions.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: workflowConfigStatusEnum('status').notNull().default('DRAFT'),
    label: text('label'),
    graph: jsonb('graph').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('workflow_versions_def_ver_uidx').on(table.definitionId, table.versionNumber),
    index('workflow_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

/** Optional product/LOB applicability for deterministic resolution. */
export const workflowAssignments = pgTable(
  'workflow_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    definitionId: uuid('definition_id')
      .notNull()
      .references(() => workflowDefinitions.id, { onDelete: 'cascade' }),
    resourceType: text('resource_type').notNull(),
    productId: uuid('product_id').references(() => insuranceProducts.id, { onDelete: 'cascade' }),
    lobId: uuid('lob_id').references(() => insuranceLobs.id, { onDelete: 'cascade' }),
    channelCode: text('channel_code'),
    priority: integer('priority').notNull().default(100),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('workflow_assignments_tenant_resource_idx').on(table.tenantId, table.resourceType),
    index('workflow_assignments_def_idx').on(table.definitionId),
  ],
);

export const workflowInstances = pgTable(
  'workflow_instances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    definitionId: uuid('definition_id')
      .notNull()
      .references(() => workflowDefinitions.id, { onDelete: 'restrict' }),
    /** Pinned version — never retargeted to latest. */
    workflowVersionId: uuid('workflow_version_id')
      .notNull()
      .references(() => workflowVersions.id, { onDelete: 'restrict' }),
    resourceType: text('resource_type').notNull(),
    resourceId: uuid('resource_id').notNull(),
    status: workflowInstanceStatusEnum('status').notNull().default('RUNNING'),
    currentStateCode: text('current_state_code').notNull(),
    contextSnapshot: jsonb('context_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    /** Optimistic concurrency for transitions. */
    versionNumber: integer('version_number').notNull().default(1),
    idempotencyKey: text('idempotency_key'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('workflow_instances_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('workflow_instances_tenant_resource_idx').on(
      table.tenantId,
      table.resourceType,
      table.resourceId,
    ),
    index('workflow_instances_tenant_status_idx').on(table.tenantId, table.status),
    index('workflow_instances_version_idx').on(table.workflowVersionId),
  ],
);

export const workflowTasks = pgTable(
  'workflow_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    workflowInstanceId: uuid('workflow_instance_id')
      .notNull()
      .references(() => workflowInstances.id, { onDelete: 'cascade' }),
    stateCode: text('state_code').notNull(),
    taskType: text('task_type').notNull().default('APPROVAL'),
    status: workflowTaskStatusEnum('status').notNull().default('PENDING'),
    priority: integer('priority').notNull().default(100),
    assignmentType: workflowAssignmentTypeEnum('assignment_type').notNull().default('ROLE'),
    assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
    assignedRoleId: uuid('assigned_role_id').references(() => roles.id, { onDelete: 'set null' }),
    assignedRoleCode: text('assigned_role_code'),
    assignedGroupId: text('assigned_group_id'),
    claimedBy: uuid('claimed_by').references(() => users.id, { onDelete: 'set null' }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    /** Parallel group key for ALL / ANY / N_OF_M. */
    parallelGroupKey: text('parallel_group_key'),
    approvalMode: workflowApprovalModeEnum('approval_mode').notNull().default('SINGLE'),
    requiredApprovals: integer('required_approvals').notNull().default(1),
    receivedApprovals: integer('received_approvals').notNull().default(0),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    completedBy: uuid('completed_by').references(() => users.id, { onDelete: 'set null' }),
    comment: text('comment'),
    reason: text('reason'),
    /** Optimistic concurrency for claim/approve. */
    versionNumber: integer('version_number').notNull().default(1),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('workflow_tasks_tenant_status_idx').on(table.tenantId, table.status),
    index('workflow_tasks_instance_idx').on(table.workflowInstanceId),
    index('workflow_tasks_assignee_idx').on(table.tenantId, table.assignedUserId),
    index('workflow_tasks_role_idx').on(table.tenantId, table.assignedRoleCode),
    index('workflow_tasks_due_idx').on(table.tenantId, table.dueAt),
  ],
);

/** Append-only workflow instance history. */
export const workflowHistory = pgTable(
  'workflow_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    workflowInstanceId: uuid('workflow_instance_id')
      .notNull()
      .references(() => workflowInstances.id, { onDelete: 'cascade' }),
    fromState: text('from_state'),
    toState: text('to_state'),
    transitionCode: text('transition_code'),
    eventType: text('event_type').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    comment: text('comment'),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('workflow_history_instance_idx').on(table.workflowInstanceId),
    index('workflow_history_tenant_idx').on(table.tenantId, table.createdAt),
  ],
);

export const workflowTaskHistory = pgTable(
  'workflow_task_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => workflowTasks.id, { onDelete: 'cascade' }),
    workflowInstanceId: uuid('workflow_instance_id')
      .notNull()
      .references(() => workflowInstances.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    comment: text('comment'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('workflow_task_history_task_idx').on(table.taskId),
    index('workflow_task_history_instance_idx').on(table.workflowInstanceId),
  ],
);

export const workflowDelegations = pgTable(
  'workflow_delegations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => workflowTasks.id, { onDelete: 'cascade' }),
    fromUserId: uuid('from_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    reason: text('reason'),
    status: text('status').notNull().default('ACTIVE'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('workflow_delegations_task_idx').on(table.taskId),
    index('workflow_delegations_to_user_idx').on(table.tenantId, table.toUserId),
  ],
);
