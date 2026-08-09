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

/**
 * Phase 12 — Finance / Accounting / General Ledger.
 * Business engines emit financial events; accounting-engine posts journals.
 * No bank integration / reconciliation / full tax / IFRS 17.
 */

export const accountTypeEnum = pgEnum('account_type', [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'INCOME',
  'EXPENSE',
]);

export const accountingPeriodStatusEnum = pgEnum('accounting_period_status', ['OPEN', 'CLOSED']);

export const journalStatusEnum = pgEnum('journal_status', [
  'DRAFT',
  'VALIDATED',
  'POSTED',
  'REVERSED',
]);

export const accountingRuleStatusEnum = pgEnum('accounting_rule_status', [
  'DRAFT',
  'PUBLISHED',
  'RETIRED',
]);

export const receivableStatusEnum = pgEnum('receivable_status', [
  'OPEN',
  'PARTIAL',
  'PAID',
  'WRITTEN_OFF',
  'CANCELLED',
]);

export const payableStatusEnum = pgEnum('payable_status', [
  'OPEN',
  'PARTIAL',
  'PAID',
  'CANCELLED',
]);

export const journalNumberSequences = pgTable(
  'journal_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    prefix: text('prefix').notNull().default('JRN'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    channelCode: text('channel_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('journal_number_sequences_tenant_uidx').on(table.tenantId)],
);

export const chartOfAccounts = pgTable(
  'chart_of_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    accountCode: text('account_code').notNull(),
    nameKey: text('name_key').notNull(),
    name: text('name').notNull(),
    accountType: accountTypeEnum('account_type').notNull(),
    parentAccountId: uuid('parent_account_id'),
    currencyCode: text('currency_code'),
    status: text('status').notNull().default('ACTIVE'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chart_of_accounts_tenant_code_uidx').on(table.tenantId, table.accountCode),
    index('chart_of_accounts_tenant_type_idx').on(table.tenantId, table.accountType),
  ],
);

export const accountingPeriods = pgTable(
  'accounting_periods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    periodCode: text('period_code').notNull(),
    name: text('name').notNull(),
    startsOn: timestamp('starts_on', { withTimezone: true }).notNull(),
    endsOn: timestamp('ends_on', { withTimezone: true }).notNull(),
    status: accountingPeriodStatusEnum('status').notNull().default('OPEN'),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('accounting_periods_tenant_code_uidx').on(table.tenantId, table.periodCode),
    index('accounting_periods_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const accountingDimensions = pgTable(
  'accounting_dimensions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    name: text('name').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('accounting_dimensions_tenant_code_uidx').on(table.tenantId, table.code)],
);

export const accountingRules = pgTable(
  'accounting_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    eventType: text('event_type').notNull(),
    status: accountingRuleStatusEnum('status').notNull().default('DRAFT'),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('accounting_rules_tenant_code_uidx').on(table.tenantId, table.code),
    index('accounting_rules_tenant_event_idx').on(table.tenantId, table.eventType),
  ],
);

export const accountingRuleVersions = pgTable(
  'accounting_rule_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => accountingRules.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: accountingRuleStatusEnum('status').notNull().default('DRAFT'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    /** Match conditions + debit/credit account codes. */
    definition: jsonb('definition').$type<Record<string, unknown>>().notNull().default({}),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('accounting_rule_versions_rule_ver_uidx').on(table.ruleId, table.versionNumber),
    index('accounting_rule_versions_tenant_idx').on(table.tenantId),
  ],
);

/**
 * Unified financial events — also the Phase 14 durable transactional outbox.
 * processingStatus: PENDING | PROCESSING | PROCESSED | RETRY | DEAD
 */
export const financialEvents = pgTable(
  'financial_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    sourceModule: text('source_module').notNull(),
    sourceId: text('source_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    transactionDate: timestamp('transaction_date', { withTimezone: true }).notNull(),
    currencyCode: text('currency_code').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    status: text('status').notNull().default('PENDING'),
    processingStatus: text('processing_status').notNull().default('PENDING'),
    journalId: uuid('journal_id'),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    attemptCount: integer('attempt_count').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedBy: text('locked_by'),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    correlationId: text('correlation_id'),
    aggregateType: text('aggregate_type'),
    aggregateId: text('aggregate_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('financial_events_idempotency_uidx').on(table.tenantId, table.idempotencyKey),
    index('financial_events_tenant_type_idx').on(table.tenantId, table.eventType),
    index('financial_events_source_idx').on(table.tenantId, table.sourceModule, table.sourceId),
    index('financial_events_outbox_poll_idx').on(table.processingStatus, table.availableAt, table.createdAt),
    index('financial_events_outbox_tenant_status_idx').on(
      table.tenantId,
      table.processingStatus,
      table.createdAt,
    ),
    index('financial_events_correlation_idx').on(table.tenantId, table.correlationId),
  ],
);

export const journals = pgTable(
  'journals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    journalNumber: text('journal_number').notNull(),
    accountingPeriodId: uuid('accounting_period_id')
      .notNull()
      .references(() => accountingPeriods.id, { onDelete: 'restrict' }),
    financialEventId: uuid('financial_event_id').references(() => financialEvents.id, {
      onDelete: 'set null',
    }),
    accountingRuleVersionId: uuid('accounting_rule_version_id').references(
      () => accountingRuleVersions.id,
      { onDelete: 'set null' },
    ),
    journalDate: timestamp('journal_date', { withTimezone: true }).notNull(),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    currencyCode: text('currency_code').notNull(),
    status: journalStatusEnum('status').notNull().default('DRAFT'),
    description: text('description'),
    totalDebit: numeric('total_debit', { precision: 20, scale: 6 }).notNull().default('0'),
    totalCredit: numeric('total_credit', { precision: 20, scale: 6 }).notNull().default('0'),
    accountingTrace: jsonb('accounting_trace').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    postedBy: uuid('posted_by').references(() => users.id, { onDelete: 'set null' }),
    reversedByJournalId: uuid('reversed_by_journal_id'),
    reversesJournalId: uuid('reverses_journal_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('journals_tenant_number_uidx').on(table.tenantId, table.journalNumber),
    index('journals_tenant_status_idx').on(table.tenantId, table.status),
    index('journals_period_idx').on(table.accountingPeriodId),
    index('journals_source_idx').on(table.tenantId, table.sourceType, table.sourceId),
  ],
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    journalId: uuid('journal_id')
      .notNull()
      .references(() => journals.id, { onDelete: 'cascade' }),
    lineNumber: integer('line_number').notNull(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => chartOfAccounts.id, { onDelete: 'restrict' }),
    accountCode: text('account_code').notNull(),
    description: text('description'),
    debitAmount: numeric('debit_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    creditAmount: numeric('credit_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    currencyCode: text('currency_code').notNull(),
    dimensions: jsonb('dimensions').$type<Record<string, unknown>>().notNull().default({}),
    reference: text('reference'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('journal_lines_journal_line_uidx').on(table.journalId, table.lineNumber),
    index('journal_lines_account_idx').on(table.accountId),
  ],
);

export const journalReversals = pgTable(
  'journal_reversals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    originalJournalId: uuid('original_journal_id')
      .notNull()
      .references(() => journals.id, { onDelete: 'restrict' }),
    reversalJournalId: uuid('reversal_journal_id')
      .notNull()
      .references(() => journals.id, { onDelete: 'restrict' }),
    reason: text('reason'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('journal_reversals_original_uidx').on(table.originalJournalId),
    index('journal_reversals_tenant_idx').on(table.tenantId),
  ],
);

export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sourceCurrency: text('source_currency').notNull(),
    targetCurrency: text('target_currency').notNull(),
    rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
    rateDate: timestamp('rate_date', { withTimezone: true }).notNull(),
    source: text('source').notNull().default('MANUAL'),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('exchange_rates_pair_date_idx').on(
      table.tenantId,
      table.sourceCurrency,
      table.targetCurrency,
      table.rateDate,
    ),
  ],
);

export const taxCodes = pgTable(
  'tax_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
    taxAccountCode: text('tax_account_code'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('tax_codes_tenant_code_uidx').on(table.tenantId, table.code)],
);

export const feeCodes = pgTable(
  'fee_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    incomeAccountCode: text('income_account_code'),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('fee_codes_tenant_code_uidx').on(table.tenantId, table.code)],
);

export const receivables = pgTable(
  'receivables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    reference: text('reference').notNull(),
    counterpartyRef: text('counterparty_ref'),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    currencyCode: text('currency_code').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    outstandingAmount: numeric('outstanding_amount', { precision: 20, scale: 6 }).notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }),
    status: receivableStatusEnum('status').notNull().default('OPEN'),
    journalId: uuid('journal_id').references(() => journals.id, { onDelete: 'set null' }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('receivables_tenant_status_idx').on(table.tenantId, table.status),
    index('receivables_source_idx').on(table.tenantId, table.sourceType, table.sourceId),
  ],
);

export const payables = pgTable(
  'payables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    reference: text('reference').notNull(),
    counterpartyRef: text('counterparty_ref'),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    currencyCode: text('currency_code').notNull(),
    amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
    outstandingAmount: numeric('outstanding_amount', { precision: 20, scale: 6 }).notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }),
    status: payableStatusEnum('status').notNull().default('OPEN'),
    journalId: uuid('journal_id').references(() => journals.id, { onDelete: 'set null' }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('payables_tenant_status_idx').on(table.tenantId, table.status),
    index('payables_source_idx').on(table.tenantId, table.sourceType, table.sourceId),
  ],
);
