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

import { tenants, users } from './iam';
import { insuranceLobs, insuranceProducts } from './insurance';

/**
 * Phase 13 — Distribution / Producer / Commission.
 * Business engines attribute producers; commission-engine calculates;
 * finance consumes COMMISSION_* events. No renewal / portal / WhatsApp / bank payouts.
 *
 * Note: policyId FKs are enforced in SQL migration to avoid circular schema imports.
 */

export const producerTypeEnum = pgEnum('producer_type', [
  'INDIVIDUAL_AGENT',
  'AGENCY',
  'BROKER',
  'CORPORATE_AGENT',
  'PARTNER',
]);

export const producerStatusEnum = pgEnum('producer_status', [
  'DRAFT',
  'ACTIVE',
  'SUSPENDED',
  'TERMINATED',
]);

export const producerLicenseStatusEnum = pgEnum('producer_license_status', [
  'ACTIVE',
  'EXPIRED',
  'REVOKED',
  'PENDING',
]);

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'ACTIVE',
  'EXPIRED',
  'TERMINATED',
  'PENDING',
]);

export const eligibilityStatusEnum = pgEnum('eligibility_status', ['ACTIVE', 'INACTIVE']);

export const commissionRuleStatusEnum = pgEnum('commission_rule_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const commissionBasisEnum = pgEnum('commission_basis', [
  'GROSS_PREMIUM',
  'NET_PREMIUM',
  'PREMIUM_AFTER_DISCOUNT',
  'PREMIUM_AFTER_TAX',
  'FIXED_AMOUNT',
]);

export const commissionTransactionTypeEnum = pgEnum('commission_transaction_type', [
  'EARNED',
  'ADJUSTMENT',
  'REVERSAL',
  'REFUND',
]);

export const commissionPayableStatusEnum = pgEnum('commission_payable_status', [
  'CALCULATED',
  'APPROVED',
  'PAYABLE',
  'PAID',
  'REVERSED',
]);

export const distributionChannels = pgTable(
  'distribution_channels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key'),
    status: text('status').notNull().default('ACTIVE'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('distribution_channels_tenant_code_uidx').on(table.tenantId, table.code),
    index('distribution_channels_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const producers = pgTable(
  'producers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerCode: text('producer_code').notNull(),
    producerType: producerTypeEnum('producer_type').notNull(),
    name: text('name').notNull(),
    legalName: text('legal_name'),
    status: producerStatusEnum('status').notNull().default('DRAFT'),
    channelId: uuid('channel_id').references(() => distributionChannels.id, {
      onDelete: 'set null',
    }),
    parentProducerId: uuid('parent_producer_id'),
    email: text('email'),
    phone: text('phone'),
    externalReference: text('external_reference'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('producers_tenant_code_uidx').on(table.tenantId, table.producerCode),
    index('producers_tenant_status_idx').on(table.tenantId, table.status),
    index('producers_tenant_parent_idx').on(table.tenantId, table.parentProducerId),
    index('producers_tenant_channel_idx').on(table.tenantId, table.channelId),
  ],
);

export const producerUsers = pgTable(
  'producer_users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleLabel: text('role_label'),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('producer_users_tenant_producer_user_uidx').on(
      table.tenantId,
      table.producerId,
      table.userId,
    ),
    index('producer_users_tenant_user_idx').on(table.tenantId, table.userId),
  ],
);

export const producerAppointments = pgTable(
  'producer_appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'cascade' }),
    lobId: uuid('lob_id').references(() => insuranceLobs.id, { onDelete: 'set null' }),
    productId: uuid('product_id').references(() => insuranceProducts.id, { onDelete: 'set null' }),
    status: appointmentStatusEnum('status').notNull().default('ACTIVE'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    reference: text('reference'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('producer_appointments_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('producer_appointments_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const producerLicenses = pgTable(
  'producer_licenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'cascade' }),
    licenseNumber: text('license_number').notNull(),
    licenseType: text('license_type').notNull(),
    issuingAuthority: text('issuing_authority'),
    issueDate: timestamp('issue_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    status: producerLicenseStatusEnum('status').notNull().default('ACTIVE'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('producer_licenses_tenant_producer_idx').on(table.tenantId, table.producerId),
    uniqueIndex('producer_licenses_tenant_number_uidx').on(
      table.tenantId,
      table.producerId,
      table.licenseNumber,
    ),
  ],
);

export const producerProductEligibility = pgTable(
  'producer_product_eligibility',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'cascade' }),
    lobId: uuid('lob_id').references(() => insuranceLobs.id, { onDelete: 'set null' }),
    productId: uuid('product_id').references(() => insuranceProducts.id, { onDelete: 'set null' }),
    channelId: uuid('channel_id').references(() => distributionChannels.id, {
      onDelete: 'set null',
    }),
    status: eligibilityStatusEnum('status').notNull().default('ACTIVE'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('producer_eligibility_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('producer_eligibility_tenant_product_idx').on(table.tenantId, table.productId),
  ],
);

export const commissionRules = pgTable(
  'commission_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    status: commissionRuleStatusEnum('status').notNull().default('DRAFT'),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    description: text('description'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commission_rules_tenant_code_uidx').on(table.tenantId, table.code),
    index('commission_rules_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const commissionRuleVersions = pgTable(
  'commission_rule_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => commissionRules.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: commissionRuleStatusEnum('status').notNull().default('DRAFT'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    /** Declarative definition: match, basis, rate, fixedAmount, tiers, splits, overrides */
    definition: jsonb('definition').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commission_rule_versions_rule_version_uidx').on(table.ruleId, table.versionNumber),
    index('commission_rule_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const commissionTiers = pgTable(
  'commission_tiers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ruleVersionId: uuid('rule_version_id')
      .notNull()
      .references(() => commissionRuleVersions.id, { onDelete: 'cascade' }),
    sequence: integer('sequence').notNull().default(1),
    minAmount: numeric('min_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    maxAmount: numeric('max_amount', { precision: 20, scale: 6 }),
    rate: numeric('rate', { precision: 12, scale: 8 }),
    fixedAmount: numeric('fixed_amount', { precision: 20, scale: 6 }),
  },
  (table) => [index('commission_tiers_version_idx').on(table.ruleVersionId)],
);

export const commissionSplits = pgTable(
  'commission_splits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ruleVersionId: uuid('rule_version_id')
      .notNull()
      .references(() => commissionRuleVersions.id, { onDelete: 'cascade' }),
    producerRole: text('producer_role').notNull().default('PRIMARY'),
    shareRate: numeric('share_rate', { precision: 12, scale: 8 }).notNull(),
    sequence: integer('sequence').notNull().default(1),
  },
  (table) => [index('commission_splits_version_idx').on(table.ruleVersionId)],
);

export const commissionTransactions = pgTable(
  'commission_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    transactionType: commissionTransactionTypeEnum('transaction_type').notNull(),
    policyId: uuid('policy_id').notNull(),
    policyVersionId: uuid('policy_version_id'),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'restrict' }),
    commissionRuleVersionId: uuid('commission_rule_version_id').references(
      () => commissionRuleVersions.id,
      { onDelete: 'set null' },
    ),
    currencyCode: text('currency_code').notNull(),
    basis: text('basis').notNull(),
    basisAmount: numeric('basis_amount', { precision: 20, scale: 6 }).notNull(),
    rate: numeric('rate', { precision: 12, scale: 8 }),
    commissionAmount: numeric('commission_amount', { precision: 20, scale: 6 }).notNull(),
    status: commissionPayableStatusEnum('status').notNull().default('CALCULATED'),
    idempotencyKey: text('idempotency_key').notNull(),
    sourceEvent: text('source_event').notNull(),
    calculationTrace: jsonb('calculation_trace')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    producerSnapshot: jsonb('producer_snapshot')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    reversedTransactionId: uuid('reversed_transaction_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commission_transactions_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('commission_transactions_tenant_policy_idx').on(table.tenantId, table.policyId),
    index('commission_transactions_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('commission_transactions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const commissionTransactionComponents = pgTable(
  'commission_transaction_components',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => commissionTransactions.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'restrict' }),
    componentType: text('component_type').notNull().default('SHARE'),
    shareRate: numeric('share_rate', { precision: 12, scale: 8 }),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    currencyCode: text('currency_code').notNull(),
    sequence: integer('sequence').notNull().default(1),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    index('commission_tx_components_tx_idx').on(table.transactionId),
    index('commission_tx_components_producer_idx').on(table.tenantId, table.producerId),
  ],
);

export const commissionStatements = pgTable(
  'commission_statements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'restrict' }),
    periodCode: text('period_code').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    currencyCode: text('currency_code').notNull(),
    totalEarned: numeric('total_earned', { precision: 20, scale: 6 }).notNull().default('0'),
    totalAdjustments: numeric('total_adjustments', { precision: 20, scale: 6 })
      .notNull()
      .default('0'),
    totalReversals: numeric('total_reversals', { precision: 20, scale: 6 }).notNull().default('0'),
    netAmount: numeric('net_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    status: text('status').notNull().default('DRAFT'),
    lineItems: jsonb('line_items').$type<unknown[]>().notNull().default([]),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commission_statements_tenant_producer_period_uidx').on(
      table.tenantId,
      table.producerId,
      table.periodCode,
    ),
    index('commission_statements_tenant_period_idx').on(table.tenantId, table.periodCode),
  ],
);

export const commissionPayables = pgTable(
  'commission_payables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    producerId: uuid('producer_id')
      .notNull()
      .references(() => producers.id, { onDelete: 'restrict' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => commissionTransactions.id, { onDelete: 'restrict' }),
    currencyCode: text('currency_code').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    outstandingAmount: numeric('outstanding_amount', { precision: 20, scale: 6 }).notNull(),
    status: commissionPayableStatusEnum('status').notNull().default('CALCULATED'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('commission_payables_tenant_tx_uidx').on(table.tenantId, table.transactionId),
    index('commission_payables_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('commission_payables_tenant_status_idx').on(table.tenantId, table.status),
  ],
);
