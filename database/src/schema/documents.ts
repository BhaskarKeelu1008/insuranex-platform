/**
 * Phase 16 — Production Document Engine schema.
 *
 * Decision (ADR 012):
 * - Generic `documents` is the authoritative store for generated outputs.
 * - Dedicated template tables own lifecycle (aligned with config statuses).
 * - `policy_documents` remains for Phase 7 compatibility; generation dual-writes
 *   and stores `documents.id` in policy_documents.metadata.documentId.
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
import { insuranceLobs, insuranceProducts } from './insurance';

export const documentTemplateStatusEnum = pgEnum('document_template_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const documentGenerationJobStatusEnum = pgEnum('document_generation_job_status', [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'RETRY',
  'FAILED',
  'CANCELLED',
]);

export const documentRecordStatusEnum = pgEnum('document_record_status', [
  'PENDING',
  'GENERATING',
  'READY',
  'FAILED',
  'SUPERSEDED',
  'ARCHIVED',
]);

/** Tenant / platform document type catalog (configurable codes). */
export const documentTypes = pgTable(
  'document_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    sourceTypes: jsonb('source_types').$type<string[]>().notNull().default([]),
    isSystem: boolean('is_system').notNull().default(false),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_types_tenant_code_uidx').on(table.tenantId, table.code),
    index('document_types_code_idx').on(table.code),
  ],
);

export const documentTemplates = pgTable(
  'document_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    documentTypeCode: text('document_type_code').notNull(),
    description: text('description'),
    status: documentTemplateStatusEnum('status').notNull().default('DRAFT'),
    defaultLocale: text('default_locale').notNull().default('en-US'),
    currentVersionNumber: integer('current_version_number').notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_templates_tenant_code_uidx').on(table.tenantId, table.code),
    index('document_templates_tenant_type_idx').on(table.tenantId, table.documentTypeCode),
    index('document_templates_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const documentTemplateVersions = pgTable(
  'document_template_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => documentTemplates.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: documentTemplateStatusEnum('status').notNull().default('DRAFT'),
    locale: text('locale').notNull().default('en-US'),
    /** Safe HTML body with {{variable.path}} placeholders only. */
    bodyHtml: text('body_html').notNull().default(''),
    headerHtml: text('header_html'),
    footerHtml: text('footer_html'),
    css: text('css').notNull().default(''),
    pageSize: text('page_size').notNull().default('A4'),
    orientation: text('orientation').notNull().default('portrait'),
    margins: jsonb('margins')
      .$type<{ top: string; right: string; bottom: string; left: string }>()
      .notNull()
      .default({ top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' }),
    /** Declared variable keys used by this version. */
    declaredVariables: jsonb('declared_variables').$type<string[]>().notNull().default([]),
    checksum: text('checksum'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_template_versions_uidx').on(table.templateId, table.versionNumber),
    index('document_template_versions_tenant_status_idx').on(table.tenantId, table.status),
    index('document_template_versions_template_idx').on(table.templateId),
  ],
);

/** Product / LOB applicability for a published template. */
export const documentTemplateAssignments = pgTable(
  'document_template_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => documentTemplates.id, { onDelete: 'cascade' }),
    documentTypeCode: text('document_type_code').notNull(),
    productId: uuid('product_id').references(() => insuranceProducts.id, { onDelete: 'cascade' }),
    lobId: uuid('lob_id').references(() => insuranceLobs.id, { onDelete: 'cascade' }),
    locale: text('locale'),
    priority: integer('priority').notNull().default(100),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('document_template_assignments_tenant_type_idx').on(table.tenantId, table.documentTypeCode),
    index('document_template_assignments_product_idx').on(table.tenantId, table.productId),
  ],
);

/** Authoritative generated document metadata (PDF / rendered output). */
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    documentTypeCode: text('document_type_code').notNull(),
    documentNumber: text('document_number'),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    sourceVersionId: text('source_version_id'),
    templateId: uuid('template_id').references(() => documentTemplates.id, { onDelete: 'set null' }),
    templateVersionId: uuid('template_version_id').references(() => documentTemplateVersions.id, {
      onDelete: 'set null',
    }),
    locale: text('locale').notNull().default('en-US'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    storageKey: text('storage_key').notNull(),
    checksum: text('checksum').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    status: documentRecordStatusEnum('status').notNull().default('READY'),
    generationKey: text('generation_key').notNull(),
    supersededByDocumentId: uuid('superseded_by_document_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('documents_tenant_generation_key_uidx').on(table.tenantId, table.generationKey),
    index('documents_tenant_source_idx').on(table.tenantId, table.sourceType, table.sourceId),
    index('documents_tenant_type_idx').on(table.tenantId, table.documentTypeCode),
    index('documents_tenant_created_idx').on(table.tenantId, table.createdAt),
  ],
);

export const documentNumberSequences = pgTable(
  'document_number_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    documentTypeCode: text('document_type_code').notNull(),
    prefix: text('prefix').notNull().default('DOC'),
    includeYear: boolean('include_year').notNull().default(true),
    padding: integer('padding').notNull().default(6),
    lastSequence: integer('last_sequence').notNull().default(0),
    yearKey: integer('year_key'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_number_sequences_tenant_type_uidx').on(table.tenantId, table.documentTypeCode),
  ],
);

/** Durable document generation jobs (NOT financial_events). */
export const documentGenerationJobs = pgTable(
  'document_generation_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    documentTypeCode: text('document_type_code').notNull(),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    sourceVersionId: text('source_version_id'),
    locale: text('locale'),
    regenerateOfDocumentId: uuid('regenerate_of_document_id').references(() => documents.id, {
      onDelete: 'set null',
    }),
    templateVersionId: uuid('template_version_id').references(() => documentTemplateVersions.id, {
      onDelete: 'set null',
    }),
    generationKey: text('generation_key').notNull(),
    status: documentGenerationJobStatusEnum('status').notNull().default('PENDING'),
    attemptCount: integer('attempt_count').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedBy: text('locked_by'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    correlationId: text('correlation_id'),
    contextSnapshot: jsonb('context_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_generation_jobs_tenant_key_uidx').on(table.tenantId, table.generationKey),
    index('document_generation_jobs_poll_idx').on(table.status, table.availableAt),
    index('document_generation_jobs_tenant_status_idx').on(table.tenantId, table.status),
    index('document_generation_jobs_correlation_idx').on(table.tenantId, table.correlationId),
  ],
);
