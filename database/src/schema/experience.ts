import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { tenants, users } from './iam';

/**
 * Per-tenant experience / white-label settings.
 * Theme JSON is validated by experience-engine allowlist (no arbitrary CSS/JS).
 */
export const tenantExperience = pgTable(
  'tenant_experience',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    defaultLocale: text('default_locale').notNull().default('en-US'),
    timezone: text('timezone').notNull().default('UTC'),
    currency: jsonb('currency').$type<Record<string, unknown>>().notNull().default({}),
    numberFormat: jsonb('number_format').$type<Record<string, unknown>>().notNull().default({}),
    dateFormat: jsonb('date_format').$type<Record<string, unknown>>().notNull().default({}),
    theme: jsonb('theme').$type<Record<string, unknown>>().notNull().default({}),
    /** When true, Accept-Language may influence presentation locale after user preference. */
    allowAcceptLanguage: boolean('allow_accept_language').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('tenant_experience_tenant_uidx').on(table.tenantId)],
);

export const tenantLocales = pgTable(
  'tenant_locales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tenant_locales_tenant_locale_uidx').on(table.tenantId, table.locale),
    index('tenant_locales_tenant_idx').on(table.tenantId),
  ],
);

/**
 * Hybrid translation storage (ADR-009).
 * tenant_id NULL = platform/system catalog.
 * tenant_id set = tenant override / tenant-specific copy.
 */
export const translations = pgTable(
  'translations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    key: text('key').notNull(),
    value: text('value').notNull(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('translations_locale_key_idx').on(table.locale, table.key),
    index('translations_tenant_idx').on(table.tenantId),
  ],
);
