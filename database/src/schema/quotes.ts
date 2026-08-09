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

/**
 * Phase 6 Quote transaction layer.
 * JSONB reserved for: config snapshot pins, calculation traces, rule payloads, approval notes.
 */

export const quoteStatusEnum = pgEnum('quote_status', [
  'DRAFT',
  'RATED',
  'REFERRED',
  'APPROVAL_PENDING',
  'APPROVED',
  'DECLINED',
  'EXPIRED',
  'CONVERTED',
]);

export const customerPartyTypeEnum = pgEnum('customer_party_type', ['INDIVIDUAL', 'ORGANIZATION']);

export const quoteChannelEnum = pgEnum('quote_channel', ['AGENT', 'BROKER', 'DIRECT', 'PARTNER']);

export const quotePremiumComponentTypeEnum = pgEnum('quote_premium_component_type', [
  'BASE',
  'COVER',
  'DISCOUNT',
  'SURCHARGE',
  'TAX',
  'FEE',
  'TOTAL',
]);

export const businessRuleStatusEnum = pgEnum('business_rule_status', [
  'DRAFT',
  'ACTIVE',
  'INACTIVE',
  'RETIRED',
]);

/** Minimal customer/insured foundation — not a full CRM. */
export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    partyType: customerPartyTypeEnum('party_type').notNull().default('INDIVIDUAL'),
    displayName: text('display_name').notNull(),
    externalRef: text('external_ref'),
    email: text('email'),
    phone: text('phone'),
    locale: text('locale'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('customers_tenant_idx').on(table.tenantId),
    uniqueIndex('customers_tenant_external_ref_uidx').on(table.tenantId, table.externalRef),
  ],
);

/** Per-tenant quote number sequence configuration + counter. */
export const quoteNumberSequences = pgTable(
  'quote_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    prefix: text('prefix').notNull().default('Q'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('quote_number_sequences_tenant_uidx').on(table.tenantId)],
);

/**
 * Configuration-driven business rules (sandboxed condition/action model).
 * conditions/actions stored as JSONB arrays — evaluated by @insuranex/rule-engine only.
 */
export const businessRules = pgTable(
  'business_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    scope: text('scope').notNull().default('QUOTE'),
    productCode: text('product_code'),
    lobCode: text('lob_code'),
    priority: integer('priority').notNull().default(100),
    conditions: jsonb('conditions').$type<unknown[]>().notNull().default([]),
    actions: jsonb('actions').$type<unknown[]>().notNull().default([]),
    status: businessRuleStatusEnum('status').notNull().default('ACTIVE'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('business_rules_tenant_code_uidx').on(table.tenantId, table.code),
    index('business_rules_tenant_product_idx').on(table.tenantId, table.productCode),
  ],
);

export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteNumber: text('quote_number').notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerDisplayName: text('customer_display_name').notNull().default(''),
    customerPartyType: customerPartyTypeEnum('customer_party_type').notNull().default('INDIVIDUAL'),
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
    status: quoteStatusEnum('status').notNull().default('DRAFT'),
    channel: quoteChannelEnum('channel').notNull().default('DIRECT'),
    /** Phase 13 — producer attribution (snapshot also retained on convert/issue). */
    producerId: uuid('producer_id').references(() => producers.id, { onDelete: 'set null' }),
    servicingProducerId: uuid('servicing_producer_id').references(() => producers.id, {
      onDelete: 'set null',
    }),
    distributionChannelCode: text('distribution_channel_code'),
    quoteDate: timestamp('quote_date', { withTimezone: true }).notNull().defaultNow(),
    effectiveDate: timestamp('effective_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    /** Canonical money strings (decimal) — never float. */
    totalPremium: numeric('total_premium', { precision: 20, scale: 6 }).notNull().default('0'),
    totalTax: numeric('total_tax', { precision: 20, scale: 6 }).notNull().default('0'),
    totalFees: numeric('total_fees', { precision: 20, scale: 6 }).notNull().default('0'),
    totalPayable: numeric('total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    currentVersionNumber: integer('current_version_number').notNull().default(1),
    /** Immutable pin of product snapshot + pricing/rules used at create/rate time. */
    configSnapshot: jsonb('config_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdByRole: text('created_by_role'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quotes_tenant_number_uidx').on(table.tenantId, table.quoteNumber),
    index('quotes_tenant_status_idx').on(table.tenantId, table.status),
    index('quotes_tenant_product_idx').on(table.tenantId, table.productId),
    index('quotes_tenant_producer_idx').on(table.tenantId, table.producerId),
    index('quotes_tenant_created_idx').on(table.tenantId, table.createdAt),
  ],
);

export const quoteVersions = pgTable(
  'quote_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: quoteStatusEnum('status').notNull().default('DRAFT'),
    productVersionId: uuid('product_version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    inputSnapshot: jsonb('input_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    configSnapshot: jsonb('config_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    calculationTrace: jsonb('calculation_trace').$type<Record<string, unknown>>().notNull().default({}),
    ruleResult: jsonb('rule_result').$type<Record<string, unknown>>().notNull().default({}),
    totalPremium: numeric('total_premium', { precision: 20, scale: 6 }).notNull().default('0'),
    totalTax: numeric('total_tax', { precision: 20, scale: 6 }).notNull().default('0'),
    totalFees: numeric('total_fees', { precision: 20, scale: 6 }).notNull().default('0'),
    totalPayable: numeric('total_payable', { precision: 20, scale: 6 }).notNull().default('0'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quote_versions_quote_number_uidx').on(table.quoteId, table.versionNumber),
    index('quote_versions_tenant_idx').on(table.tenantId),
  ],
);

export const quoteRisks = pgTable(
  'quote_risks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    riskTypeCode: text('risk_type_code').notNull(),
    sequence: integer('sequence').notNull().default(1),
    displayName: text('display_name').notNull().default(''),
    fieldValues: jsonb('field_values').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quote_risks_quote_version_idx').on(table.quoteVersionId),
    uniqueIndex('quote_risks_version_seq_uidx').on(table.quoteVersionId, table.sequence),
  ],
);

export const quoteCovers = pgTable(
  'quote_covers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    coverCode: text('cover_code').notNull(),
    assignmentKind: text('assignment_kind').notNull().default('OPTIONAL'),
    selected: boolean('selected').notNull().default(false),
    mandatory: boolean('mandatory').notNull().default(false),
    limitAmount: numeric('limit_amount', { precision: 20, scale: 6 }),
    deductibleAmount: numeric('deductible_amount', { precision: 20, scale: 6 }),
    excessAmount: numeric('excess_amount', { precision: 20, scale: 6 }),
    sublimitAmount: numeric('sublimit_amount', { precision: 20, scale: 6 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quote_covers_quote_version_idx').on(table.quoteVersionId),
    uniqueIndex('quote_covers_version_code_uidx').on(table.quoteVersionId, table.coverCode),
  ],
);

export const quoteFieldValues = pgTable(
  'quote_field_values',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    quoteRiskId: uuid('quote_risk_id').references(() => quoteRisks.id, { onDelete: 'cascade' }),
    fieldCode: text('field_code').notNull(),
    section: text('section').notNull().default('main'),
    value: jsonb('value').$type<unknown>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quote_field_values_version_idx').on(table.quoteVersionId),
    uniqueIndex('quote_field_values_version_field_risk_uidx').on(
      table.quoteVersionId,
      table.fieldCode,
      table.quoteRiskId,
    ),
  ],
);

export const quotePremiumComponents = pgTable(
  'quote_premium_components',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    componentType: quotePremiumComponentTypeEnum('component_type').notNull(),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull().default('0'),
    currencyCode: text('currency_code').notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('quote_premium_components_version_idx').on(table.quoteVersionId)],
);

export const quoteRuleResults = pgTable(
  'quote_rule_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    ruleCode: text('rule_code').notNull(),
    outcome: text('outcome').notNull(),
    messages: jsonb('messages').$type<unknown[]>().notNull().default([]),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('quote_rule_results_version_idx').on(table.quoteVersionId)],
);

/** Simple approval foundation — not a full workflow engine. */
export const quoteApprovals = pgTable(
  'quote_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    quoteVersionId: uuid('quote_version_id')
      .notNull()
      .references(() => quoteVersions.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    reasonKey: text('reason_key'),
    reasonText: text('reason_text'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    notes: text('notes'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('quote_approvals_quote_idx').on(table.quoteId)],
);
