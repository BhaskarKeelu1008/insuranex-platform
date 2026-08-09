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
import { claims } from './claims';
import { reinsuranceAllocations } from './reinsurance';

/**
 * Phase 11 — Claims Settlement + Payment (no GL / accounting).
 */

export const settlementStatusEnum = pgEnum('settlement_status', [
  'DRAFT',
  'CALCULATED',
  'REVIEW',
  'APPROVAL_PENDING',
  'APPROVED',
  'REJECTED',
  'PARTIALLY_PAID',
  'PAID',
  'CANCELLED',
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'REQUESTED',
  'APPROVAL_PENDING',
  'APPROVED',
  'PROCESSING',
  'SUCCESS',
  'FAILED',
  'CANCELLED',
]);

export const recoveryStatusEnum = pgEnum('recovery_status', [
  'EXPECTED',
  'PARTIAL',
  'RECOVERED',
  'WRITTEN_OFF',
  'CANCELLED',
]);

export const salvageStatusEnum = pgEnum('salvage_status', [
  'ESTIMATED',
  'REALIZED',
  'CANCELLED',
]);

export const paymentNumberSequences = pgTable(
  'payment_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    prefix: text('prefix').notNull().default('PAY'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    channelCode: text('channel_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('payment_number_sequences_tenant_uidx').on(table.tenantId)],
);

/** Immutable settlement calculation versions. */
export const settlementVersions = pgTable(
  'settlement_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: settlementStatusEnum('status').notNull().default('DRAFT'),
    currencyCode: text('currency_code').notNull(),
    claimedAmount: numeric('claimed_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    assessedAmount: numeric('assessed_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    coverLimit: numeric('cover_limit', { precision: 20, scale: 6 }),
    sublimit: numeric('sublimit', { precision: 20, scale: 6 }),
    sumInsured: numeric('sum_insured', { precision: 20, scale: 6 }),
    deductibleAmount: numeric('deductible_amount', { precision: 20, scale: 6 }),
    excessAmount: numeric('excess_amount', { precision: 20, scale: 6 }),
    depreciationAmount: numeric('depreciation_amount', { precision: 20, scale: 6 }),
    recoveryAmount: numeric('recovery_amount', { precision: 20, scale: 6 }),
    salvageAmount: numeric('salvage_amount', { precision: 20, scale: 6 }),
    approvedAmount: numeric('approved_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    outstandingAmount: numeric('outstanding_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    /** Optimistic concurrency for payment balance updates. */
    paymentLockVersion: integer('payment_lock_version').notNull().default(1),
    reason: text('reason'),
    configSnapshot: jsonb('config_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    inputSnapshot: jsonb('input_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    resultSnapshot: jsonb('result_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    calculationTrace: jsonb('calculation_trace').$type<Record<string, unknown>>().notNull().default({}),
    reinsuranceTrace: jsonb('reinsurance_trace').$type<Record<string, unknown>>().notNull().default({}),
    reinsuranceAllocationId: uuid('reinsurance_allocation_id').references(() => reinsuranceAllocations.id, {
      onDelete: 'set null',
    }),
    grossSettlement: numeric('gross_settlement', { precision: 20, scale: 6 }),
    retentionShare: numeric('retention_share', { precision: 20, scale: 6 }),
    cededShare: numeric('ceded_share', { precision: 20, scale: 6 }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('settlement_versions_claim_ver_uidx').on(table.claimId, table.versionNumber),
    index('settlement_versions_claim_idx').on(table.claimId),
    index('settlement_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const settlementComponents = pgTable(
  'settlement_components',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    settlementVersionId: uuid('settlement_version_id')
      .notNull()
      .references(() => settlementVersions.id, { onDelete: 'cascade' }),
    componentCode: text('component_code').notNull(),
    sequence: integer('sequence').notNull().default(1),
    inputAmount: numeric('input_amount', { precision: 20, scale: 6 }),
    outputAmount: numeric('output_amount', { precision: 20, scale: 6 }),
    applied: boolean('applied').notNull().default(true),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('settlement_components_version_idx').on(table.settlementVersionId)],
);

export const settlementApprovals = pgTable(
  'settlement_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    settlementVersionId: uuid('settlement_version_id')
      .notNull()
      .references(() => settlementVersions.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('settlement_approvals_settlement_idx').on(table.settlementVersionId)],
);

export const claimPayments = pgTable(
  'claim_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    settlementVersionId: uuid('settlement_version_id')
      .notNull()
      .references(() => settlementVersions.id, { onDelete: 'restrict' }),
    paymentNumber: text('payment_number').notNull(),
    /** Idempotency key: tenant + settlement + client key. */
    idempotencyKey: text('idempotency_key').notNull(),
    status: paymentStatusEnum('status').notNull().default('REQUESTED'),
    currencyCode: text('currency_code').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    payeeRef: text('payee_ref'),
    failureReason: text('failure_reason'),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('claim_payments_tenant_number_uidx').on(table.tenantId, table.paymentNumber),
    uniqueIndex('claim_payments_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('claim_payments_claim_idx').on(table.claimId),
    index('claim_payments_settlement_idx').on(table.settlementVersionId),
  ],
);

export const paymentEvents = pgTable(
  'payment_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => claimPayments.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    message: text('message'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('payment_events_payment_idx').on(table.paymentId)],
);

export const claimRecoveries = pgTable(
  'claim_recoveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    recoveryType: text('recovery_type').notNull().default('THIRD_PARTY'),
    expectedAmount: numeric('expected_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    recoveredAmount: numeric('recovered_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    currencyCode: text('currency_code').notNull(),
    status: recoveryStatusEnum('status').notNull().default('EXPECTED'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_recoveries_claim_idx').on(table.claimId)],
);

export const claimSalvage = pgTable(
  'claim_salvage',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    estimatedValue: numeric('estimated_value', { precision: 20, scale: 6 }).notNull().default('0'),
    realizedValue: numeric('realized_value', { precision: 20, scale: 6 }),
    currencyCode: text('currency_code').notNull(),
    status: salvageStatusEnum('status').notNull().default('ESTIMATED'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_salvage_claim_idx').on(table.claimId)],
);

/** Finance integration hooks — Phase 12 consumers. No GL posting here. */
export const claimFinancialEvents = pgTable(
  'claim_financial_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    settlementVersionId: uuid('settlement_version_id').references(() => settlementVersions.id, {
      onDelete: 'set null',
    }),
    paymentId: uuid('payment_id').references(() => claimPayments.id, { onDelete: 'set null' }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('claim_financial_events_claim_idx').on(table.claimId),
    index('claim_financial_events_type_idx').on(table.tenantId, table.eventType),
  ],
);
