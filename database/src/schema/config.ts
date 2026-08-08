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

export const configScopeEnum = pgEnum('config_scope', [
  'PLATFORM',
  'COUNTRY',
  'TENANT',
  'BUSINESS_UNIT',
  'PRODUCT',
  'PRODUCT_VERSION',
]);

export const configComponentTypeEnum = pgEnum('config_component_type', [
  'GENERIC',
  'MODULE',
  'MENU',
  'SCREEN',
  'FIELD',
  'FIELD_GROUP',
  'FORM',
  'FORM_VERSION',
  'PRODUCT',
  'PRODUCT_VERSION',
  'RULE',
  'RATING',
  'WORKFLOW',
  'DOCUMENT',
  'NOTIFICATION',
]);

export const configStatusEnum = pgEnum('config_status', [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
]);

export const fieldTechnicalTypeEnum = pgEnum('field_technical_type', [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'INTEGER',
  'DECIMAL',
  'BOOLEAN',
  'DATE',
  'DATETIME',
  'CURRENCY',
  'SELECT',
  'MULTI_SELECT',
  'FILE',
  'REFERENCE',
  'ADDRESS',
  'TABLE',
]);

export const fieldLibraryTierEnum = pgEnum('field_library_tier', [
  'SYSTEM',
  'PLATFORM',
  'TENANT',
  'PRODUCT',
  'CUSTOM',
]);

export const fieldOptionsSourceEnum = pgEnum('field_options_source', [
  'STATIC',
  'REFERENCE',
  'DYNAMIC',
]);

export const configDependencyTypeEnum = pgEnum('config_dependency_type', [
  'REQUIRES',
  'REFERENCES',
  'EXTENDS',
]);

/**
 * Logical configuration artifact (identity). Behavior lives on versions.
 * Phase 3: tenant-scoped rows only (PLATFORM scope reserved for later platform templates).
 */
export const configurationItems = pgTable(
  'configuration_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    scope: configScopeEnum('scope').notNull().default('TENANT'),
    componentType: configComponentTypeEnum('component_type').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Inheritance parent within the same tenant (BASE + OVERRIDE foundation). */
    inheritsFromItemId: uuid('inherits_from_item_id'),
    /**
     * Controlled metadata only (e.g. translations placeholder).
     * Do not store identity/status/version here — use relational columns.
     */
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('configuration_items_tenant_type_code_uidx').on(
      table.tenantId,
      table.componentType,
      table.code,
    ),
    index('configuration_items_tenant_scope_idx').on(table.tenantId, table.scope),
    index('configuration_items_tenant_status_type_idx').on(table.tenantId, table.componentType),
  ],
);

/** Immutable once PUBLISHED — never overwrite payload of published rows. */
export const configurationVersions = pgTable(
  'configuration_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    configurationItemId: uuid('configuration_item_id')
      .notNull()
      .references(() => configurationItems.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: configStatusEnum('status').notNull().default('DRAFT'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    checksum: text('checksum').notNull().default(''),
    supersedesVersionId: uuid('supersedes_version_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    validatedBy: uuid('validated_by').references(() => users.id, { onDelete: 'set null' }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('configuration_versions_item_number_uidx').on(
      table.configurationItemId,
      table.versionNumber,
    ),
    index('configuration_versions_tenant_status_idx').on(table.tenantId, table.status),
  ],
);

export const configurationDependencies = pgTable(
  'configuration_dependencies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    fromVersionId: uuid('from_version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'cascade' }),
    toItemId: uuid('to_item_id')
      .notNull()
      .references(() => configurationItems.id, { onDelete: 'restrict' }),
    dependencyType: configDependencyTypeEnum('dependency_type').notNull().default('REFERENCES'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('configuration_dependencies_unique_uidx').on(
      table.fromVersionId,
      table.toItemId,
      table.dependencyType,
    ),
    index('configuration_dependencies_tenant_idx').on(table.tenantId),
    index('configuration_dependencies_to_item_idx').on(table.toItemId),
  ],
);

/**
 * Deployable package stub (DEV → UAT → PROD later).
 * Phase 3 persists metadata only — no full deployment pipeline.
 */
export const configurationPackages = pgTable(
  'configuration_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    versionLabel: text('version_label').notNull(),
    sourceEnvironment: text('source_environment').notNull().default('DEV'),
    targetEnvironment: text('target_environment'),
    checksum: text('checksum').notNull().default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('configuration_packages_tenant_code_version_uidx').on(
      table.tenantId,
      table.code,
      table.versionLabel,
    ),
  ],
);

/**
 * Field library specialization linked 1:1 to a configuration_item (component_type=FIELD).
 * Versioned snapshots live in configuration_versions.payload.
 */
export const fieldDefinitions = pgTable(
  'field_definitions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    configurationItemId: uuid('configuration_item_id')
      .notNull()
      .references(() => configurationItems.id, { onDelete: 'cascade' }),
    technicalType: fieldTechnicalTypeEnum('technical_type').notNull(),
    semanticType: text('semantic_type').notNull(),
    label: text('label').notNull(),
    /** Stable translation key for Experience Engine (canonical identity remains `code` on item). */
    labelKey: text('label_key').notNull().default(''),
    descriptionKey: text('description_key').notNull().default(''),
    /** Locale → label map for field library localization. */
    translations: jsonb('translations').$type<Record<string, string>>().notNull().default({}),
    required: boolean('required').notNull().default(false),
    readOnly: boolean('read_only').notNull().default(false),
    visible: boolean('visible').notNull().default(true),
    defaultValue: text('default_value'),
    validation: jsonb('validation').$type<Record<string, unknown>>().notNull().default({}),
    optionsSource: fieldOptionsSourceEnum('options_source').notNull().default('STATIC'),
    formatting: jsonb('formatting').$type<Record<string, unknown>>().notNull().default({}),
    libraryTier: fieldLibraryTierEnum('library_tier').notNull().default('TENANT'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('field_definitions_item_uidx').on(table.configurationItemId),
    index('field_definitions_tenant_semantic_idx').on(table.tenantId, table.semanticType),
  ],
);

export const fieldOptions = pgTable(
  'field_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    fieldDefinitionId: uuid('field_definition_id')
      .notNull()
      .references(() => fieldDefinitions.id, { onDelete: 'cascade' }),
    value: text('value').notNull(),
    label: text('label').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('field_options_field_value_uidx').on(table.fieldDefinitionId, table.value),
    index('field_options_tenant_idx').on(table.tenantId),
  ],
);
