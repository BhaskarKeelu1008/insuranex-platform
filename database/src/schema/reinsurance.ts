import {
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

import { configStatusEnum } from './config';
import { tenants, users } from './iam';
import { policies, policyRisks, policyVersions } from './policies';

/**
 * Phase 9 — Generic Reinsurance Configuration + Allocation.
 * JSONB reserved for version payloads, allocation snapshots, and calculation traces.
 */

export const reinsuranceTreatyTypeEnum = pgEnum('reinsurance_treaty_type', [
  'QUOTA_SHARE',
  'SURPLUS',
  'EXCESS_OF_LOSS',
  'FACULTATIVE',
]);

export const reinsuranceTransactionTypeEnum = pgEnum('reinsurance_transaction_type', [
  'ALLOCATION',
  'REALLOCATION',
  'REVERSAL',
  'ADJUSTMENT',
]);

export const reinsuranceAllocationStatusEnum = pgEnum('reinsurance_allocation_status', [
  'CALCULATED',
  'ACTIVE',
  'SUPERSEDED',
  'REVERSED',
]);

export const reinsuranceParticipantRoleEnum = pgEnum('reinsurance_participant_role', [
  'COMPANY',
  'REINSURER',
  'BROKER',
]);

/** Reinsurer master — no financial credentials. */
export const reinsurers = pgTable(
  'reinsurers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    legalName: text('legal_name'),
    countryCode: text('country_code'),
    status: text('status').notNull().default('ACTIVE'),
    contactMetadata: jsonb('contact_metadata').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurers_tenant_code_uidx').on(table.tenantId, table.code),
    index('reinsurers_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

/** Broker / intermediary foundation. */
export const reinsuranceBrokers = pgTable(
  'reinsurance_brokers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('reinsurance_brokers_tenant_code_uidx').on(table.tenantId, table.code)],
);

export const reinsurancePrograms = pgTable(
  'reinsurance_programs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    underwritingYear: integer('underwriting_year').notNull(),
    currencyCode: text('currency_code').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    priority: integer('priority').notNull().default(100),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurance_programs_tenant_code_uidx').on(table.tenantId, table.code),
    index('reinsurance_programs_year_idx').on(table.tenantId, table.underwritingYear),
  ],
);

export const reinsuranceTreaties = pgTable(
  'reinsurance_treaties',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    programId: uuid('program_id')
      .notNull()
      .references(() => reinsurancePrograms.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    treatyType: reinsuranceTreatyTypeEnum('treaty_type').notNull(),
    currencyCode: text('currency_code').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    priority: integer('priority').notNull().default(100),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    applicableLobs: jsonb('applicable_lobs').$type<string[]>().notNull().default([]),
    applicableProducts: jsonb('applicable_products').$type<string[]>().notNull().default([]),
    applicableCovers: jsonb('applicable_covers').$type<string[]>().notNull().default([]),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurance_treaties_tenant_code_uidx').on(table.tenantId, table.code),
    index('reinsurance_treaties_program_idx').on(table.programId),
    index('reinsurance_treaties_type_idx').on(table.treatyType),
  ],
);

/**
 * Versioned treaty configuration — reuses config_status lifecycle (DRAFT…PUBLISHED…).
 * Published versions are immutable.
 */
export const reinsuranceTreatyVersions = pgTable(
  'reinsurance_treaty_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    treatyId: uuid('treaty_id')
      .notNull()
      .references(() => reinsuranceTreaties.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: configStatusEnum('status').notNull().default('DRAFT'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    /** Company retention share as decimal rate string e.g. "0.40" for QS / facultative. */
    companyRetentionRate: numeric('company_retention_rate', { precision: 20, scale: 10 }),
    /** Ceded share as decimal rate string e.g. "0.60". */
    cededRate: numeric('ceded_rate', { precision: 20, scale: 10 }),
    /** Surplus / XOL retention amount (company line / attachment). */
    retentionAmount: numeric('retention_amount', { precision: 20, scale: 6 }),
    /** Surplus lines capacity (e.g. 5). */
    capacityLines: numeric('capacity_lines', { precision: 20, scale: 6 }),
    /** XOL layer limit. */
    layerLimit: numeric('layer_limit', { precision: 20, scale: 6 }),
    /** XOL attachment point. */
    attachmentPoint: numeric('attachment_point', { precision: 20, scale: 6 }),
    /** Structured sections/layers + eligibility rules + FX extension stubs. */
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurance_treaty_versions_uidx').on(table.treatyId, table.versionNumber),
    index('reinsurance_treaty_versions_status_idx').on(table.tenantId, table.status),
    index('reinsurance_treaty_versions_effective_idx').on(table.effectiveFrom, table.effectiveTo),
  ],
);

export const reinsuranceTreatySections = pgTable(
  'reinsurance_treaty_sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    treatyVersionId: uuid('treaty_version_id')
      .notNull()
      .references(() => reinsuranceTreatyVersions.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    sequence: integer('sequence').notNull().default(0),
    attachmentPoint: numeric('attachment_point', { precision: 20, scale: 6 }),
    layerLimit: numeric('layer_limit', { precision: 20, scale: 6 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('reinsurance_treaty_sections_version_idx').on(table.treatyVersionId)],
);

export const reinsuranceParticipants = pgTable(
  'reinsurance_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    treatyVersionId: uuid('treaty_version_id')
      .notNull()
      .references(() => reinsuranceTreatyVersions.id, { onDelete: 'cascade' }),
    role: reinsuranceParticipantRoleEnum('role').notNull(),
    reinsurerId: uuid('reinsurer_id').references(() => reinsurers.id, { onDelete: 'set null' }),
    brokerId: uuid('broker_id').references(() => reinsuranceBrokers.id, { onDelete: 'set null' }),
    /** Share as decimal rate string e.g. "0.30". */
    shareRate: numeric('share_rate', { precision: 20, scale: 10 }).notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('reinsurance_participants_version_idx').on(table.treatyVersionId)],
);

export const reinsuranceTransactions = pgTable(
  'reinsurance_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => policies.id, { onDelete: 'cascade' }),
    policyVersionId: uuid('policy_version_id')
      .notNull()
      .references(() => policyVersions.id, { onDelete: 'cascade' }),
    transactionType: reinsuranceTransactionTypeEnum('transaction_type').notNull().default('ALLOCATION'),
    /** Idempotency: tenant + execution_key unique. */
    executionKey: text('execution_key').notNull(),
    status: text('status').notNull().default('EXECUTED'),
    currencyCode: text('currency_code').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurance_transactions_execution_uidx').on(table.tenantId, table.executionKey),
    index('reinsurance_transactions_policy_idx').on(table.policyId, table.policyVersionId),
  ],
);

export const reinsuranceAllocations = pgTable(
  'reinsurance_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => reinsuranceTransactions.id, { onDelete: 'cascade' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => policies.id, { onDelete: 'cascade' }),
    policyVersionId: uuid('policy_version_id')
      .notNull()
      .references(() => policyVersions.id, { onDelete: 'cascade' }),
    policyRiskId: uuid('policy_risk_id').references(() => policyRisks.id, { onDelete: 'set null' }),
    treatyId: uuid('treaty_id').references(() => reinsuranceTreaties.id, { onDelete: 'set null' }),
    treatyVersionId: uuid('treaty_version_id').references(() => reinsuranceTreatyVersions.id, {
      onDelete: 'set null',
    }),
    status: reinsuranceAllocationStatusEnum('status').notNull().default('ACTIVE'),
    /** Unique per risk+treaty+version for concurrency/idempotency. */
    allocationKey: text('allocation_key').notNull(),
    currencyCode: text('currency_code').notNull(),
    grossSumInsured: numeric('gross_sum_insured', { precision: 20, scale: 6 }).notNull(),
    grossPremium: numeric('gross_premium', { precision: 20, scale: 6 }).notNull(),
    retentionSumInsured: numeric('retention_sum_insured', { precision: 20, scale: 6 }).notNull(),
    retentionPremium: numeric('retention_premium', { precision: 20, scale: 6 }).notNull(),
    cededSumInsured: numeric('ceded_sum_insured', { precision: 20, scale: 6 }).notNull(),
    cededPremium: numeric('ceded_premium', { precision: 20, scale: 6 }).notNull(),
    cededRate: numeric('ceded_rate', { precision: 20, scale: 10 }),
    retentionRate: numeric('retention_rate', { precision: 20, scale: 10 }),
    coverCode: text('cover_code'),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull().default({}),
    calculationTrace: jsonb('calculation_trace').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('reinsurance_allocations_key_uidx').on(table.tenantId, table.allocationKey),
    index('reinsurance_allocations_policy_idx').on(table.policyId, table.policyVersionId),
  ],
);

export const reinsuranceAllocationComponents = pgTable(
  'reinsurance_allocation_components',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    allocationId: uuid('allocation_id')
      .notNull()
      .references(() => reinsuranceAllocations.id, { onDelete: 'cascade' }),
    role: reinsuranceParticipantRoleEnum('role').notNull(),
    reinsurerId: uuid('reinsurer_id').references(() => reinsurers.id, { onDelete: 'set null' }),
    brokerId: uuid('broker_id').references(() => reinsuranceBrokers.id, { onDelete: 'set null' }),
    participantCode: text('participant_code').notNull(),
    shareRate: numeric('share_rate', { precision: 20, scale: 10 }).notNull(),
    sumInsured: numeric('sum_insured', { precision: 20, scale: 6 }).notNull(),
    premium: numeric('premium', { precision: 20, scale: 6 }).notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('reinsurance_allocation_components_alloc_idx').on(table.allocationId)],
);

/** FX extension point — foundation only; no live FX APIs. */
export const reinsuranceFxReferences = pgTable(
  'reinsurance_fx_references',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sourceCurrency: text('source_currency').notNull(),
    targetCurrency: text('target_currency').notNull(),
    rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
    rateDate: timestamp('rate_date', { withTimezone: true }).notNull(),
    roundingMode: text('rounding_mode').notNull().default('HALF_UP'),
    status: text('status').notNull().default('ACTIVE'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('reinsurance_fx_tenant_pair_idx').on(table.tenantId, table.sourceCurrency, table.targetCurrency),
  ],
);
