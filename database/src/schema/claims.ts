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
import { customers } from './quotes';
import { policies, policyCovers, policyRisks, policyVersions } from './policies';
import { reinsuranceAllocations } from './reinsurance';

/**
 * Phase 10 — Generic Claims + FNOL.
 * JSONB reserved for claim snapshots, extensible FNOL fields, and coverage traces.
 */

export const claimStatusEnum = pgEnum('claim_status', [
  'FNOL',
  'REGISTERED',
  'UNDER_REVIEW',
  'REFERRED',
  'APPROVED',
  'REJECTED',
  'SETTLEMENT_PENDING',
  'CLOSED',
]);

export const coverageResultEnum = pgEnum('coverage_result', [
  'ELIGIBLE',
  'NOT_ELIGIBLE',
  'REFER',
]);

export const claimDocumentTypeEnum = pgEnum('claim_document_type', [
  'ACCIDENT_REPORT',
  'POLICE_REPORT',
  'PHOTO',
  'INVOICE',
  'RECEIPT',
  'SURVEY_REPORT',
  'IDENTITY_DOCUMENT',
  'OTHER',
]);

export const claimEventTypeEnum = pgEnum('claim_event_type', [
  'FNOL_RECEIVED',
  'CLAIM_REGISTERED',
  'DOCUMENT_ADDED',
  'ASSESSMENT_STARTED',
  'ASSESSMENT_COMPLETED',
  'REFERRED',
  'APPROVED',
  'REJECTED',
  'RESERVE_CHANGED',
  'NOTE_ADDED',
  'STATUS_CHANGED',
  'ASSIGNED',
  'COVERAGE_VERIFIED',
]);

export const claimNumberSequences = pgTable(
  'claim_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    prefix: text('prefix').notNull().default('CLM'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    channelCode: text('channel_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('claim_number_sequences_tenant_uidx').on(table.tenantId)],
);

export const claims = pgTable(
  'claims',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimNumber: text('claim_number').notNull(),
    /** Idempotency key for FNOL retries. */
    fnolKey: text('fnol_key').notNull(),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => policies.id, { onDelete: 'restrict' }),
    policyVersionId: uuid('policy_version_id')
      .notNull()
      .references(() => policyVersions.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    claimantDisplayName: text('claimant_display_name').notNull().default(''),
    productCode: text('product_code'),
    lobCode: text('lob_code'),
    status: claimStatusEnum('status').notNull().default('FNOL'),
    /** Optimistic concurrency for reserve/status updates. */
    versionNumber: integer('version_number').notNull().default(1),
    lossDate: timestamp('loss_date', { withTimezone: true }).notNull(),
    reportedDate: timestamp('reported_date', { withTimezone: true }).notNull().defaultNow(),
    lossLocation: text('loss_location'),
    lossType: text('loss_type'),
    lossDescription: text('loss_description'),
    currencyCode: text('currency_code').notNull(),
    estimatedLoss: numeric('estimated_loss', { precision: 20, scale: 6 }).notNull().default('0'),
    currentReserve: numeric('current_reserve', { precision: 20, scale: 6 }).notNull().default('0'),
    /** Phase 11 financial denormalized fields — reserve remains separate. */
    assessedAmount: numeric('assessed_amount', { precision: 20, scale: 6 }),
    approvedSettlementAmount: numeric('approved_settlement_amount', { precision: 20, scale: 6 }),
    paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    deductibleAmount: numeric('deductible_amount', { precision: 20, scale: 6 }),
    eligibleAmount: numeric('eligible_amount', { precision: 20, scale: 6 }),
    coverageResult: coverageResultEnum('coverage_result'),
    fraudFlag: text('fraud_flag').notNull().default('NORMAL'),
    /** Pins policy version + coverage decision inputs. */
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull().default({}),
    coverageTrace: jsonb('coverage_trace').$type<Record<string, unknown>>().notNull().default({}),
    /** Extensible FNOL / product fields. */
    fieldValues: jsonb('field_values').$type<Record<string, unknown>>().notNull().default({}),
    assignedHandlerId: uuid('assigned_handler_id').references(() => users.id, { onDelete: 'set null' }),
    reinsuranceAllocationId: uuid('reinsurance_allocation_id').references(() => reinsuranceAllocations.id, {
      onDelete: 'set null',
    }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('claims_tenant_number_uidx').on(table.tenantId, table.claimNumber),
    uniqueIndex('claims_tenant_fnol_key_uidx').on(table.tenantId, table.fnolKey),
    index('claims_tenant_status_idx').on(table.tenantId, table.status),
    index('claims_policy_idx').on(table.policyId),
  ],
);

export const claimRisks = pgTable(
  'claim_risks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    policyRiskId: uuid('policy_risk_id').references(() => policyRisks.id, { onDelete: 'set null' }),
    riskTypeCode: text('risk_type_code').notNull(),
    displayName: text('display_name').notNull().default(''),
    sequence: integer('sequence').notNull().default(1),
    fieldValues: jsonb('field_values').$type<Record<string, unknown>>().notNull().default({}),
    riskSnapshot: jsonb('risk_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_risks_claim_idx').on(table.claimId)],
);

export const claimCovers = pgTable(
  'claim_covers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    policyCoverId: uuid('policy_cover_id').references(() => policyCovers.id, { onDelete: 'set null' }),
    coverCode: text('cover_code').notNull(),
    coverageResult: coverageResultEnum('coverage_result'),
    claimedAmount: numeric('claimed_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    limitAmount: numeric('limit_amount', { precision: 20, scale: 6 }),
    deductibleAmount: numeric('deductible_amount', { precision: 20, scale: 6 }),
    eligibleAmount: numeric('eligible_amount', { precision: 20, scale: 6 }),
    coverSnapshot: jsonb('cover_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_covers_claim_idx').on(table.claimId)],
);

export const claimEvents = pgTable(
  'claim_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    eventType: claimEventTypeEnum('event_type').notNull(),
    messageKey: text('message_key'),
    message: text('message'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_events_claim_idx').on(table.claimId)],
);

export const claimNotes = pgTable(
  'claim_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    visibility: text('visibility').notNull().default('INTERNAL'),
    authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_notes_claim_idx').on(table.claimId)],
);

export const claimDocuments = pgTable(
  'claim_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    documentType: claimDocumentTypeEnum('document_type').notNull().default('OTHER'),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull().default('text/plain'),
    storageKey: text('storage_key').notNull(),
    checksum: text('checksum'),
    bytes: integer('bytes'),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [index('claim_documents_claim_idx').on(table.claimId)],
);

export const claimReserves = pgTable(
  'claim_reserves',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    currentAmount: numeric('current_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    currencyCode: text('currency_code').notNull(),
    reserveVersion: integer('reserve_version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('claim_reserves_claim_uidx').on(table.claimId)],
);

export const claimReserveTransactions = pgTable(
  'claim_reserve_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    reserveId: uuid('reserve_id')
      .notNull()
      .references(() => claimReserves.id, { onDelete: 'cascade' }),
    oldAmount: numeric('old_amount', { precision: 20, scale: 6 }).notNull(),
    newAmount: numeric('new_amount', { precision: 20, scale: 6 }).notNull(),
    adjustment: numeric('adjustment', { precision: 20, scale: 6 }).notNull(),
    reason: text('reason'),
    reserveVersion: integer('reserve_version').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_reserve_tx_claim_idx').on(table.claimId)],
);

export const claimAssignments = pgTable(
  'claim_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    assigneeUserId: uuid('assignee_user_id').references(() => users.id, { onDelete: 'set null' }),
    assigneeRole: text('assignee_role').notNull().default('INTERNAL_HANDLER'),
    status: text('status').notNull().default('ACTIVE'),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
    assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [index('claim_assignments_claim_idx').on(table.claimId)],
);

export const claimAssessments = pgTable(
  'claim_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    assessorRole: text('assessor_role').notNull().default('INTERNAL_HANDLER'),
    assessorUserId: uuid('assessor_user_id').references(() => users.id, { onDelete: 'set null' }),
    summary: text('summary'),
    /** Phase 11 — assessed amount used as settlement basis when present. */
    assessedAmount: numeric('assessed_amount', { precision: 20, scale: 6 }),
    assessmentDate: timestamp('assessment_date', { withTimezone: true }),
    resultPayload: jsonb('result_payload').$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_assessments_claim_idx').on(table.claimId)],
);

export const claimApprovals = pgTable(
  'claim_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => claims.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('claim_approvals_claim_idx').on(table.claimId)],
);
