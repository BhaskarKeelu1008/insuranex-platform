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

import { configurationVersions } from './config';
import { producers } from './distribution';
import { tenants, users } from './iam';
import { insuranceLobs, insuranceProducts, insuranceSubClasses } from './insurance';
import { customers, quotes, quoteVersions } from './quotes';

/**
 * Phase 7 Policy issuance layer.
 * JSONB reserved for immutable issuance snapshots and document metadata only.
 */

export const policyStatusEnum = pgEnum('policy_status', [
  'DRAFT',
  'PENDING_ISSUANCE',
  'ISSUED',
  'ACTIVE',
  'EXPIRED',
  'CANCELLED',
]);

export const policyPartyRoleEnum = pgEnum('policy_party_role', [
  'POLICYHOLDER',
  'INSURED',
  'BENEFICIARY',
]);

export const policyDocumentTypeEnum = pgEnum('policy_document_type', [
  'POLICY_SCHEDULE',
  'POLICY_CERTIFICATE',
]);

export const policyNumberSequences = pgTable(
  'policy_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    prefix: text('prefix').notNull().default('POL'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    channelCode: text('channel_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('policy_number_sequences_tenant_uidx').on(table.tenantId)],
);

/**
 * Idempotency: unique (tenant_id, quote_id, quote_version_id) prevents double issuance
 * for the same approved quote version.
 */
export const policies = pgTable(
  'policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    policyNumber: text('policy_number').notNull(),
    currentVersionNumber: integer('current_version_number').notNull().default(1),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'restrict' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'restrict' }),
    /** Issuance idempotency key — quoteId + quoteVersionId. */
    issuanceKey: text('issuance_key').notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerDisplayName: text('customer_display_name').notNull().default(''),
    lobId: uuid('lob_id')
      .notNull()
      .references(() => insuranceLobs.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => insuranceProducts.id, { onDelete: 'restrict' }),
    productVersionId: uuid('product_version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    subClassId: uuid('sub_class_id').references(() => insuranceSubClasses.id, { onDelete: 'set null' }),
    currencyCode: text('currency_code').notNull(),
    status: policyStatusEnum('status').notNull().default('PENDING_ISSUANCE'),
    /** Phase 13 — immutable distribution attribution at issuance (also in snapshot). */
    producerId: uuid('producer_id').references(() => producers.id, { onDelete: 'set null' }),
    servicingProducerId: uuid('servicing_producer_id').references(() => producers.id, {
      onDelete: 'set null',
    }),
    distributionChannelCode: text('distribution_channel_code'),
    producerCode: text('producer_code'),
    producerSnapshot: jsonb('producer_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
    cancellationDate: timestamp('cancellation_date', { withTimezone: true }),
    totalPremium: numeric('total_premium', { precision: 20, scale: 6 }).notNull().default('0'),
    totalTax: numeric('total_tax', { precision: 20, scale: 6 }).notNull().default('0'),
    totalFees: numeric('total_fees', { precision: 20, scale: 6 }).notNull().default('0'),
    totalPayable: numeric('total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    /** Immutable contractual snapshot at issuance. */
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('policies_tenant_number_uidx').on(table.tenantId, table.policyNumber),
    uniqueIndex('policies_tenant_issuance_key_uidx').on(table.tenantId, table.issuanceKey),
    index('policies_tenant_status_idx').on(table.tenantId, table.status),
    index('policies_tenant_quote_idx').on(table.tenantId, table.quoteId),
    index('policies_tenant_customer_idx').on(table.tenantId, table.customerDisplayName),
    index('policies_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('policies_tenant_created_idx').on(table.tenantId, table.createdAt),
  ],
);

/** Version 1 is immutable after ISSUED. Future endorsements create later versions. */
export const policyVersions = pgTable(
  'policy_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => policies.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: policyStatusEnum('status').notNull().default('ISSUED'),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'restrict' }),
    productVersionId: uuid('product_version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull().default({}),
    totalPremium: numeric('total_premium', { precision: 20, scale: 6 }).notNull().default('0'),
    totalTax: numeric('total_tax', { precision: 20, scale: 6 }).notNull().default('0'),
    totalFees: numeric('total_fees', { precision: 20, scale: 6 }).notNull().default('0'),
    totalPayable: numeric('total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('policy_versions_policy_number_uidx').on(table.policyId, table.versionNumber),
    index('policy_versions_tenant_idx').on(table.tenantId),
  ],
);

export const policyParties = pgTable(
  'policy_parties',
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
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    role: policyPartyRoleEnum('role').notNull().default('POLICYHOLDER'),
    displayName: text('display_name').notNull(),
    partySnapshot: jsonb('party_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('policy_parties_version_idx').on(table.policyVersionId)],
);

export const policyRisks = pgTable(
  'policy_risks',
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
    riskTypeCode: text('risk_type_code').notNull(),
    riskReference: text('risk_reference').notNull().default(''),
    sequence: integer('sequence').notNull().default(1),
    displayName: text('display_name').notNull().default(''),
    fieldValues: jsonb('field_values').$type<Record<string, unknown>>().notNull().default({}),
    riskSnapshot: jsonb('risk_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('policy_risks_version_idx').on(table.policyVersionId),
    uniqueIndex('policy_risks_version_seq_uidx').on(table.policyVersionId, table.sequence),
  ],
);

export const policyCovers = pgTable(
  'policy_covers',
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
    policyRiskId: uuid('policy_risk_id').references(() => policyRisks.id, { onDelete: 'cascade' }),
    coverCode: text('cover_code').notNull(),
    assignmentKind: text('assignment_kind').notNull().default('OPTIONAL'),
    selected: boolean('selected').notNull().default(true),
    mandatory: boolean('mandatory').notNull().default(false),
    limitAmount: numeric('limit_amount', { precision: 20, scale: 6 }),
    deductibleAmount: numeric('deductible_amount', { precision: 20, scale: 6 }),
    excessAmount: numeric('excess_amount', { precision: 20, scale: 6 }),
    sublimitAmount: numeric('sublimit_amount', { precision: 20, scale: 6 }),
    premiumAmount: numeric('premium_amount', { precision: 20, scale: 6 }),
    coverSnapshot: jsonb('cover_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('policy_covers_version_idx').on(table.policyVersionId)],
);

export const policyPremiumComponents = pgTable(
  'policy_premium_components',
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
    componentType: text('component_type').notNull(),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull().default('0'),
    currencyCode: text('currency_code').notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('policy_premium_components_version_idx').on(table.policyVersionId)],
);

export const policyDocuments = pgTable(
  'policy_documents',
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
    documentType: policyDocumentTypeEnum('document_type').notNull(),
    documentNumber: text('document_number'),
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull().default('text/plain'),
    checksum: text('checksum'),
    fileName: text('file_name').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    generatedBy: uuid('generated_by').references(() => users.id, { onDelete: 'set null' }),
    generatedAt: timestamp('generated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('policy_documents_policy_idx').on(table.policyId),
    index('policy_documents_version_idx').on(table.policyVersionId),
  ],
);
