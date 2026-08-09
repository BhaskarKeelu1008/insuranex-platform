import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { tenants, users } from './iam';
import { policies, policyVersions } from './policies';

/**
 * Phase 8 Policy Servicing — generic transactions (endorsement, cancellation, reinstatement, correction).
 * JSONB reserved for change sets, proposed snapshots, and rating/rule traces.
 */

export const policyTransactionKindEnum = pgEnum('policy_transaction_kind', [
  'ENDORSEMENT',
  'CANCELLATION',
  'REINSTATEMENT',
  'CORRECTION',
]);

export const policyTransactionStatusEnum = pgEnum('policy_transaction_status', [
  'DRAFT',
  'VALIDATED',
  'SUBMITTED',
  'APPROVAL_PENDING',
  'APPROVED',
  'REJECTED',
  'EXECUTED',
  'CANCELLED',
]);

export const policyChangeOpEnum = pgEnum('policy_change_op', ['ADD', 'REMOVE', 'REPLACE', 'UPDATE']);

/** Configurable transaction / endorsement type catalog (tenant or platform). */
export const policyTransactionTypes = pgTable(
  'policy_transaction_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    transactionKind: policyTransactionKindEnum('transaction_kind').notNull().default('ENDORSEMENT'),
    applicableLobs: jsonb('applicable_lobs').$type<string[]>().notNull().default([]),
    applicableProducts: jsonb('applicable_products').$type<string[]>().notNull().default([]),
    allowedFields: jsonb('allowed_fields').$type<string[]>().notNull().default([]),
    allowedSections: jsonb('allowed_sections').$type<string[]>().notNull().default([]),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    recalculationRequired: boolean('recalculation_required').notNull().default(false),
    documentGenerationRequired: boolean('document_generation_required').notNull().default(true),
    allowBackdating: boolean('allow_backdating').notNull().default(false),
    effectiveDateRules: jsonb('effective_date_rules').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('ACTIVE'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('policy_transaction_types_tenant_code_uidx').on(table.tenantId, table.code),
    index('policy_transaction_types_kind_idx').on(table.transactionKind),
  ],
);

export const policyTransactions = pgTable(
  'policy_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => policies.id, { onDelete: 'cascade' }),
    transactionTypeId: uuid('transaction_type_id').references(() => policyTransactionTypes.id, {
      onDelete: 'set null',
    }),
    transactionTypeCode: text('transaction_type_code').notNull(),
    transactionKind: policyTransactionKindEnum('transaction_kind').notNull(),
    status: policyTransactionStatusEnum('status').notNull().default('DRAFT'),
    /** Optimistic concurrency — must match policies.currentVersionNumber at execute. */
    basePolicyVersionNumber: integer('base_policy_version_number').notNull(),
    resultingPolicyVersionId: uuid('resulting_policy_version_id').references(() => policyVersions.id, {
      onDelete: 'set null',
    }),
    resultingPolicyVersionNumber: integer('resulting_policy_version_number'),
    /** Idempotent execute key: policyId:transactionId */
    executionKey: text('execution_key').notNull(),
    effectiveDate: timestamp('effective_date', { withTimezone: true }).notNull(),
    reasonCode: text('reason_code'),
    reasonText: text('reason_text'),
    currencyCode: text('currency_code').notNull(),
    previousTotalPayable: numeric('previous_total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    newTotalPayable: numeric('new_total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    premiumAdjustment: numeric('premium_adjustment', { precision: 20, scale: 6 }).notNull().default('0'),
    changeSet: jsonb('change_set').$type<unknown[]>().notNull().default([]),
    proposedSnapshot: jsonb('proposed_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    calculationTrace: jsonb('calculation_trace').$type<Record<string, unknown>>().notNull().default({}),
    ruleResult: jsonb('rule_result').$type<Record<string, unknown>>().notNull().default({}),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    executedAt: timestamp('executed_at', { withTimezone: true }),
    executedBy: uuid('executed_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('policy_transactions_tenant_execution_key_uidx').on(table.tenantId, table.executionKey),
    index('policy_transactions_policy_idx').on(table.policyId),
    index('policy_transactions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const policyTransactionChanges = pgTable(
  'policy_transaction_changes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => policyTransactions.id, { onDelete: 'cascade' }),
    fieldKey: text('field_key').notNull(),
    op: policyChangeOpEnum('op').notNull().default('UPDATE'),
    oldValue: jsonb('old_value').$type<unknown>(),
    newValue: jsonb('new_value').$type<unknown>(),
    section: text('section').notNull().default('main'),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('policy_transaction_changes_tx_idx').on(table.transactionId)],
);

export const policyTransactionApprovals = pgTable(
  'policy_transaction_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => policyTransactions.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('policy_transaction_approvals_tx_idx').on(table.transactionId)],
);
