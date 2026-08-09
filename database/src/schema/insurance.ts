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
import { sql } from 'drizzle-orm';

import { configurationItems } from './config';
import { tenants, users } from './iam';

/**
 * Phase 5 GI domain masters.
 * JSONB used only for flexible config: limits, eligibility stubs, overrides, snapshots.
 */

export const insuranceMasterStatusEnum = pgEnum('insurance_master_status', [
  'DRAFT',
  'ACTIVE',
  'INACTIVE',
  'RETIRED',
]);

export const insuranceBusinessStatusEnum = pgEnum('insurance_business_status', [
  'DRAFT',
  'ACTIVE',
  'INACTIVE',
  'RETIRED',
]);

export const insuranceCoverAssignmentKindEnum = pgEnum('insurance_cover_assignment_kind', [
  'MANDATORY',
  'OPTIONAL',
  'EXTENSION',
]);

export const insuranceFieldTargetTypeEnum = pgEnum('insurance_field_target_type', [
  'PRODUCT',
  'SUB_CLASS',
  'COVER',
  'RISK_TYPE',
]);

/** Tenant-scoped LOB catalog. */
export const insuranceLobs = pgTable(
  'insurance_lobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    status: insuranceMasterStatusEnum('status').notNull().default('ACTIVE'),
    displayOrder: integer('display_order').notNull().default(0),
    iconRef: text('icon_ref'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_lobs_tenant_code_uidx').on(table.tenantId, table.code),
    index('insurance_lobs_tenant_idx').on(table.tenantId),
  ],
);

/**
 * Reusable covers. tenant_id NULL = platform catalog (readable by all tenants).
 * limit_config: sumInsured/min/max/deductible/excess/sublimit foundation only.
 */
export const insuranceCovers = pgTable(
  'insurance_covers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    category: text('category').notNull().default('GENERAL'),
    status: insuranceMasterStatusEnum('status').notNull().default('ACTIVE'),
    displayOrder: integer('display_order').notNull().default(0),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    limitConfig: jsonb('limit_config').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_covers_tenant_code_uidx')
      .on(table.tenantId, table.code)
      .where(sql`${table.tenantId} is not null`),
    uniqueIndex('insurance_covers_platform_code_uidx')
      .on(table.code)
      .where(sql`${table.tenantId} is null`),
    index('insurance_covers_tenant_idx').on(table.tenantId),
  ],
);

/** Risk subject types (VEHICLE, BUILDING, CARGO, DRONE, …). Platform when tenant_id null. */
export const insuranceRiskTypes = pgTable(
  'insurance_risk_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    status: insuranceMasterStatusEnum('status').notNull().default('ACTIVE'),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_risk_types_tenant_code_uidx')
      .on(table.tenantId, table.code)
      .where(sql`${table.tenantId} is not null`),
    uniqueIndex('insurance_risk_types_platform_code_uidx')
      .on(table.code)
      .where(sql`${table.tenantId} is null`),
    index('insurance_risk_types_tenant_idx').on(table.tenantId),
  ],
);

/**
 * Tenant products. business_status ≠ configuration_versions.status.
 * configuration_item_id links to PRODUCT component for lifecycle versions/snapshots.
 */
export const insuranceProducts = pgTable(
  'insurance_products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    lobId: uuid('lob_id')
      .notNull()
      .references(() => insuranceLobs.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    businessStatus: insuranceBusinessStatusEnum('business_status').notNull().default('DRAFT'),
    displayOrder: integer('display_order').notNull().default(0),
    supportedCurrencies: jsonb('supported_currencies').$type<string[]>().notNull().default([]),
    supportedLocales: jsonb('supported_locales').$type<string[]>().notNull().default([]),
    configurationItemId: uuid('configuration_item_id')
      .notNull()
      .references(() => configurationItems.id, { onDelete: 'restrict' }),
    templateCode: text('template_code'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    /** Pricing foundation stubs only — no calculation engine. */
    pricingConfig: jsonb('pricing_config').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_products_tenant_code_uidx').on(table.tenantId, table.code),
    uniqueIndex('insurance_products_config_item_uidx').on(table.configurationItemId),
    index('insurance_products_tenant_lob_idx').on(table.tenantId, table.lobId),
  ],
);

/** Product 1:N Sub-Class. */
export const insuranceSubClasses = pgTable(
  'insurance_sub_classes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => insuranceProducts.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    status: insuranceMasterStatusEnum('status').notNull().default('ACTIVE'),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_sub_classes_product_code_uidx').on(table.productId, table.code),
    index('insurance_sub_classes_product_idx').on(table.productId),
  ],
);

/**
 * Cover assignment to product (and optional sub-class).
 * assignment_kind EXTENSION = optional benefit / rider foundation.
 */
export const insuranceCoverAssignments = pgTable(
  'insurance_cover_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => insuranceProducts.id, { onDelete: 'cascade' }),
    subClassId: uuid('sub_class_id').references(() => insuranceSubClasses.id, { onDelete: 'cascade' }),
    coverId: uuid('cover_id')
      .notNull()
      .references(() => insuranceCovers.id, { onDelete: 'restrict' }),
    assignmentKind: insuranceCoverAssignmentKindEnum('assignment_kind').notNull().default('OPTIONAL'),
    mandatory: boolean('mandatory').notNull().default(false),
    defaultSelected: boolean('default_selected').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(0),
    eligibility: jsonb('eligibility').$type<Record<string, unknown>>().notNull().default({}),
    dependencies: jsonb('dependencies').$type<Record<string, unknown>>().notNull().default({}),
    exclusions: jsonb('exclusions').$type<Record<string, unknown>>().notNull().default({}),
    limitOverrides: jsonb('limit_overrides').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('insurance_cover_assignments_product_idx').on(table.productId),
    index('insurance_cover_assignments_tenant_idx').on(table.tenantId),
  ],
);

export const insuranceProductRisks = pgTable(
  'insurance_product_risks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => insuranceProducts.id, { onDelete: 'cascade' }),
    riskTypeId: uuid('risk_type_id')
      .notNull()
      .references(() => insuranceRiskTypes.id, { onDelete: 'restrict' }),
    displayOrder: integer('display_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_product_risks_product_risk_uidx').on(table.productId, table.riskTypeId),
    index('insurance_product_risks_product_idx').on(table.productId),
  ],
);

/**
 * Field library reference + presentation/behavior overrides.
 * Precedence: assignment overrides → field definition defaults.
 */
export const insuranceFieldAssignments = pgTable(
  'insurance_field_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    targetType: insuranceFieldTargetTypeEnum('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    fieldItemId: uuid('field_item_id')
      .notNull()
      .references(() => configurationItems.id, { onDelete: 'restrict' }),
    section: text('section').notNull().default('main'),
    displayOrder: integer('display_order').notNull().default(0),
    required: boolean('required'),
    readOnly: boolean('read_only'),
    visible: boolean('visible'),
    defaultValue: text('default_value'),
    validationOverride: jsonb('validation_override').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_field_assignments_target_field_uidx').on(
      table.targetType,
      table.targetId,
      table.fieldItemId,
    ),
    index('insurance_field_assignments_tenant_idx').on(table.tenantId),
    index('insurance_field_assignments_target_idx').on(table.targetType, table.targetId),
  ],
);

/** Template catalog for Create-from-Template clone. */
export const insuranceProductTemplates = pgTable(
  'insurance_product_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameKey: text('name_key').notNull(),
    descriptionKey: text('description_key').notNull().default(''),
    lobCode: text('lob_code').notNull(),
    status: insuranceMasterStatusEnum('status').notNull().default('ACTIVE'),
    sourceSnapshot: jsonb('source_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('insurance_product_templates_tenant_code_uidx')
      .on(table.tenantId, table.code)
      .where(sql`${table.tenantId} is not null`),
    uniqueIndex('insurance_product_templates_platform_code_uidx')
      .on(table.code)
      .where(sql`${table.tenantId} is null`),
  ],
);
