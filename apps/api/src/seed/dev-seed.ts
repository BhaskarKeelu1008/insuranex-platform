/**
 * Development-only bootstrap seed (Phase 2–10).
 * Creates Tenant A / Tenant B with distinct experience themes, translations,
 * example fields, GI LOB/products, quote/policy/claim number sequences,
 * policy transaction types, reinsurance programs/treaties, and Example Customer Form.
 * NEVER use default credentials in production.
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import * as bcrypt from 'bcryptjs';
import { checksumPayload } from '@insuranex/config-engine';
import {
  buildPlatformMessageRows,
  DEFAULT_CURRENCY_USD,
  DEFAULT_CURRENCY_VND,
  DEFAULT_THEME,
  validateTheme,
} from '@insuranex/experience-engine';
import {
  configurationItems,
  configurationVersions,
  createDb,
  createPool,
  fieldDefinitions,
  fieldOptions,
  permissions,
  rolePermissions,
  roles,
  tenantExperience,
  tenantLocales,
  tenants,
  translations,
  userRoles,
  users,
} from '@insuranex/database';
import { and, eq, isNull } from 'drizzle-orm';

import { PLATFORM_PERMISSIONS } from '../common/permissions.catalog';
import { seedPlatformInsuranceCatalog, seedTenantInsurance } from './insurance-seed';
import { seedPlatformPolicyTransactionTypes } from './policy-transaction-seed';
import { seedTenantQuotes } from './quote-seed';
import { seedTenantReinsurance } from './reinsurance-seed';
import { seedTenantClaims } from './claims-seed';
import { seedTenantFinance } from './finance-seed';
import { seedTenantDistribution } from './distribution-seed';
import { seedTenantDocuments } from './document-seed';
import { seedTenantWorkflows } from './workflow-seed';
import { seedTenantNotifications } from './notification-seed';
import {
  filterTenantAdminPermissions,
  seedPhase19Onboarding,
  seedPlatformOperator,
} from './tenant-seed';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

/** Platform translation catalog (en-US, vi-VN, zh-CN, hi-IN) — single source of truth. */
const PLATFORM_MESSAGES = buildPlatformMessageRows();

type Db = ReturnType<typeof createDb>;

async function ensurePermissions(db: Db) {
  for (const perm of PLATFORM_PERMISSIONS) {
    const existing = await db
      .select()
      .from(permissions)
      .where(and(eq(permissions.resource, perm.resource), eq(permissions.action, perm.action)))
      .limit(1);
    if (!existing[0]) {
      await db.insert(permissions).values({
        resource: perm.resource,
        action: perm.action,
        description: perm.description,
        metadata: { phase: 4 },
      });
    }
  }
  return db.select().from(permissions);
}

async function ensurePlatformTranslations(db: Db) {
  for (const row of PLATFORM_MESSAGES) {
    const existing = await db
      .select()
      .from(translations)
      .where(
        and(
          isNull(translations.tenantId),
          eq(translations.locale, row.locale),
          eq(translations.key, row.key),
        ),
      )
      .limit(1);
    if (!existing[0]) {
      await db.insert(translations).values({
        tenantId: null,
        locale: row.locale,
        key: row.key,
        value: row.value,
      });
    } else if (existing[0].value !== row.value) {
      await db
        .update(translations)
        .set({ value: row.value, updatedAt: new Date() })
        .where(eq(translations.id, existing[0].id));
    }
  }
}

async function seedTenant(
  db: Db,
  allPerms: Array<{ id: string; resource: string; action: string }>,
  opts: {
    code: string;
    name: string;
    email: string;
    password: string;
    defaultLocale: string;
    timezone: string;
    locales: string[];
    currency: Record<string, unknown>;
    theme: Record<string, unknown>;
  },
) {
  let [tenant] = await db.select().from(tenants).where(eq(tenants.code, opts.code)).limit(1);
  if (!tenant) {
    [tenant] = await db
      .insert(tenants)
      .values({ code: opts.code, name: opts.name, status: 'ACTIVE' })
      .returning();
    console.log(`[seed] created tenant ${opts.code}`);
  }
  if (!tenant) throw new Error(`Failed tenant ${opts.code}`);

  const roleCode = 'TENANT_ADMIN';
  let [role] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.tenantId, tenant.id), eq(roles.code, roleCode)))
    .limit(1);
  if (!role) {
    [role] = await db
      .insert(roles)
      .values({
        tenantId: tenant.id,
        code: roleCode,
        name: 'Tenant Administrator',
        description: 'Bootstrap admin with platform permissions',
      })
      .returning();
  }
  if (!role) throw new Error('role missing');

  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
  const tenantPerms = filterTenantAdminPermissions(allPerms);
  if (tenantPerms.length) {
    await db.insert(rolePermissions).values(
      tenantPerms.map((p) => ({
        tenantId: tenant.id,
        roleId: role.id,
        permissionId: p.id,
      })),
    );
  }

  let [admin] = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenant.id), eq(users.email, opts.email)))
    .limit(1);
  if (!admin) {
    const passwordHash = await bcrypt.hash(opts.password, 12);
    [admin] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: opts.email,
        passwordHash,
        firstName: 'Dev',
        lastName: 'Admin',
        status: 'ACTIVE',
        preferredLocale: opts.defaultLocale,
      })
      .returning();
    console.log(`[seed] created admin ${opts.email} @ ${opts.code}`);
  }
  if (!admin) throw new Error('admin missing');

  const assignment = await db
    .select()
    .from(userRoles)
    .where(and(eq(userRoles.userId, admin.id), eq(userRoles.roleId, role.id)))
    .limit(1);
  if (!assignment[0]) {
    await db.insert(userRoles).values({
      tenantId: tenant.id,
      userId: admin.id,
      roleId: role.id,
    });
  }

  const [exp] = await db
    .select()
    .from(tenantExperience)
    .where(eq(tenantExperience.tenantId, tenant.id))
    .limit(1);
  if (!exp) {
    await db.insert(tenantExperience).values({
      tenantId: tenant.id,
      defaultLocale: opts.defaultLocale,
      timezone: opts.timezone,
      currency: opts.currency,
      numberFormat: {},
      dateFormat: { dateStyle: 'short', timeStyle: 'short' },
      theme: opts.theme,
      allowAcceptLanguage: false,
    });
  } else {
    await db
      .update(tenantExperience)
      .set({
        defaultLocale: opts.defaultLocale,
        timezone: opts.timezone,
        currency: opts.currency,
        theme: opts.theme,
        updatedAt: new Date(),
      })
      .where(eq(tenantExperience.id, exp.id));
  }

  await db.delete(tenantLocales).where(eq(tenantLocales.tenantId, tenant.id));
  await db.insert(tenantLocales).values(
    opts.locales.map((locale) => ({
      tenantId: tenant.id,
      locale,
      enabled: true,
    })),
  );

  await seedExampleFieldsAndForm(db, tenant.id, admin.id);
  return { tenant, adminId: admin.id };
}

async function ensureField(
  db: Db,
  tenantId: string,
  userId: string,
  field: {
    code: string;
    name: string;
    label: string;
    technicalType:
      | 'TEXT'
      | 'DATE'
      | 'CURRENCY'
      | 'SELECT'
      | 'TEXTAREA'
      | 'NUMBER'
      | 'INTEGER'
      | 'DECIMAL'
      | 'BOOLEAN'
      | 'DATETIME'
      | 'MULTI_SELECT';
    semanticType: string;
    translations: Record<string, string>;
    options?: Array<{ value: string; label: string }>;
    validation?: Record<string, unknown>;
  },
) {
  const existing = await db
    .select()
    .from(configurationItems)
    .where(
      and(
        eq(configurationItems.tenantId, tenantId),
        eq(configurationItems.componentType, 'FIELD'),
        eq(configurationItems.code, field.code),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const labelKey = `field.${field.code}.label`;
  const payload = {
    technicalType: field.technicalType,
    semanticType: field.semanticType,
    label: field.label,
    labelKey,
    translations: field.translations,
    validation: field.validation ?? {},
  };

  const [item] = await db
    .insert(configurationItems)
    .values({
      tenantId,
      scope: 'TENANT',
      componentType: 'FIELD',
      code: field.code,
      name: field.name,
      description: 'Phase 4 generic example field',
      createdBy: userId,
      updatedBy: userId,
    })
    .returning();
  if (!item) throw new Error('field item');

  await db.insert(configurationVersions).values({
    tenantId,
    configurationItemId: item.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    payload,
    checksum: checksumPayload(payload),
    createdBy: userId,
    publishedBy: userId,
    publishedAt: new Date(),
  });

  const [def] = await db
    .insert(fieldDefinitions)
    .values({
      tenantId,
      configurationItemId: item.id,
      technicalType: field.technicalType,
      semanticType: field.semanticType,
      label: field.label,
      labelKey,
      descriptionKey: `field.${field.code}.description`,
      translations: field.translations,
      validation: field.validation ?? {},
      optionsSource: field.options ? 'STATIC' : 'STATIC',
      libraryTier: 'TENANT',
    })
    .returning();

  if (def && field.options?.length) {
    await db.insert(fieldOptions).values(
      field.options.map((opt, index) => ({
        tenantId,
        fieldDefinitionId: def.id,
        value: opt.value,
        label: opt.label,
        sortOrder: index,
      })),
    );
  }

  return item;
}

async function seedExampleFieldsAndForm(db: Db, tenantId: string, userId: string) {
  const localeLabels = {
    'en-US': true,
    'vi-VN': true,
    'zh-CN': true,
    'hi-IN': true,
  } as const;

  await ensureField(db, tenantId, userId, {
    code: 'example.customer.name',
    name: 'Customer Name',
    label: 'Customer Name',
    technicalType: 'TEXT',
    semanticType: 'PERSON_NAME',
    translations: {
      'en-US': 'Customer Name',
      'vi-VN': 'Tên khách hàng',
      'zh-CN': '客户姓名',
      'hi-IN': 'ग्राहक का नाम',
    },
    validation: { required: true, maxLength: 100 },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.customer.email',
    name: 'Email',
    label: 'Email',
    technicalType: 'TEXT',
    semanticType: 'EMAIL',
    translations: {
      'en-US': 'Email',
      'vi-VN': 'Email',
      'zh-CN': '电子邮件',
      'hi-IN': 'ईमेल',
    },
    validation: { required: true, pattern: '^[^@]+@[^@]+\\.[^@]+$' },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.customer.dateOfBirth',
    name: 'Date of Birth',
    label: 'Date of Birth',
    technicalType: 'DATE',
    semanticType: 'DATE_OF_BIRTH',
    translations: {
      'en-US': 'Date of Birth',
      'vi-VN': 'Ngày sinh',
      'zh-CN': '出生日期',
      'hi-IN': 'जन्म तिथि',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.amount',
    name: 'Amount',
    label: 'Amount',
    technicalType: 'CURRENCY',
    semanticType: 'MONEY_AMOUNT',
    translations: {
      'en-US': 'Amount',
      'vi-VN': 'Số tiền',
      'zh-CN': '金额',
      'hi-IN': 'राशि',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.customer.country',
    name: 'Country',
    label: 'Country',
    technicalType: 'SELECT',
    semanticType: 'COUNTRY_CODE',
    translations: {
      'en-US': 'Country',
      'vi-VN': 'Quốc gia',
      'zh-CN': '国家',
      'hi-IN': 'देश',
    },
    options: [
      { value: 'US', label: 'United States' },
      { value: 'VN', label: 'Vietnam' },
      { value: 'CN', label: 'China' },
      { value: 'IN', label: 'India' },
    ],
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.sumAssured',
    name: 'Sum Assured',
    label: 'Sum Assured',
    technicalType: 'CURRENCY',
    semanticType: 'MONEY_AMOUNT',
    translations: {
      'en-US': 'Sum Assured',
      'vi-VN': 'Số tiền bảo hiểm',
      'zh-CN': '保额',
      'hi-IN': 'बीमा राशि',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.premium',
    name: 'Premium',
    label: 'Premium',
    technicalType: 'CURRENCY',
    semanticType: 'MONEY_AMOUNT',
    translations: {
      'en-US': 'Premium',
      'vi-VN': 'Phí bảo hiểm',
      'zh-CN': '保费',
      'hi-IN': 'प्रीमियम',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.policyTerm',
    name: 'Policy Term',
    label: 'Policy Term',
    technicalType: 'INTEGER',
    semanticType: 'DURATION_YEARS',
    translations: {
      'en-US': 'Policy Term',
      'vi-VN': 'Thời hạn hợp đồng',
      'zh-CN': '保险期限',
      'hi-IN': 'पॉलिसी अवधि',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.effectiveDate',
    name: 'Effective Date',
    label: 'Effective Date',
    technicalType: 'DATE',
    semanticType: 'EFFECTIVE_DATE',
    translations: {
      'en-US': 'Effective Date',
      'vi-VN': 'Ngày hiệu lực',
      'zh-CN': '生效日期',
      'hi-IN': 'प्रभावी तिथि',
    },
  });
  await ensureField(db, tenantId, userId, {
    code: 'example.status',
    name: 'Status',
    label: 'Status',
    technicalType: 'SELECT',
    semanticType: 'STATUS_CODE',
    translations: {
      'en-US': 'Status',
      'vi-VN': 'Trạng thái',
      'zh-CN': '状态',
      'hi-IN': 'स्थिति',
    },
    options: [
      { value: 'DRAFT', label: 'Draft' },
      { value: 'ACTIVE', label: 'Active' },
      { value: 'LAPSED', label: 'Lapsed' },
    ],
  });

  void localeLabels;

  await seedFormIfMissing(db, tenantId, userId, {
    code: 'example.customer.form',
    name: 'Example Customer Form',
    description: 'Phase 4 generic demonstration form',
    schema: {
      schemaVersion: 1,
      sections: [
        {
          code: 'main',
          labelKey: 'form.example.customer.section.main',
          order: 1,
          fields: [
            { fieldCode: 'example.customer.name', order: 1, required: true },
            { fieldCode: 'example.customer.email', order: 2, required: true },
            { fieldCode: 'example.customer.dateOfBirth', order: 3 },
            { fieldCode: 'example.amount', order: 4 },
            { fieldCode: 'example.customer.country', order: 5 },
          ],
        },
      ],
    },
  });

  await seedFormIfMissing(db, tenantId, userId, {
    code: 'example.policy.demo',
    name: 'Policy Illustration Demo',
    description: 'Localized field-label demonstration for Experience Engine',
    schema: {
      schemaVersion: 1,
      sections: [
        {
          code: 'main',
          labelKey: 'form.example.demo.section.main',
          order: 1,
          fields: [
            { fieldCode: 'example.customer.name', order: 1, required: true },
            { fieldCode: 'example.sumAssured', order: 2, required: true },
            { fieldCode: 'example.premium', order: 3, required: true },
            { fieldCode: 'example.policyTerm', order: 4 },
            { fieldCode: 'example.effectiveDate', order: 5 },
            { fieldCode: 'example.status', order: 6 },
          ],
        },
      ],
    },
  });
}

async function seedFormIfMissing(
  db: Db,
  tenantId: string,
  userId: string,
  opts: {
    code: string;
    name: string;
    description: string;
    schema: Record<string, unknown>;
  },
) {
  const existingForm = await db
    .select()
    .from(configurationItems)
    .where(
      and(
        eq(configurationItems.tenantId, tenantId),
        eq(configurationItems.componentType, 'FORM'),
        eq(configurationItems.code, opts.code),
      ),
    )
    .limit(1);
  if (existingForm[0]) return;

  const [item] = await db
    .insert(configurationItems)
    .values({
      tenantId,
      scope: 'TENANT',
      componentType: 'FORM',
      code: opts.code,
      name: opts.name,
      description: opts.description,
      createdBy: userId,
      updatedBy: userId,
    })
    .returning();
  if (!item) return;

  await db.insert(configurationVersions).values({
    tenantId,
    configurationItemId: item.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    payload: opts.schema,
    checksum: checksumPayload(opts.schema),
    createdBy: userId,
    publishedBy: userId,
    publishedAt: new Date(),
  });

  await db.insert(configurationVersions).values({
    tenantId,
    configurationItemId: item.id,
    versionNumber: 2,
    status: 'DRAFT',
    payload: opts.schema,
    checksum: checksumPayload(opts.schema),
    createdBy: userId,
  });
}

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Refusing to seed in production without ALLOW_PROD_SEED=true');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeDevOnly!';
  const pool = createPool(databaseUrl);
  const db = createDb(pool);

  try {
    const allPerms = await ensurePermissions(db);
    await ensurePlatformTranslations(db);
    const platformInsurance = await seedPlatformInsuranceCatalog(db);

    const themeA = validateTheme({
      ...DEFAULT_THEME,
      colors: {
        primary: '#0b3a5b',
        secondary: '#1e4b6b',
        accent: '#0ea5e9',
        background: '#f0f7fb',
        text: '#0b1f2a',
      },
      shape: { borderRadius: 10 },
      branding: {
        logoUrl: '/branding/demo/tenant-a-logo.svg',
        faviconUrl: '/branding/platform/favicon.svg',
        loginBackgroundUrl: null,
      },
    });

    const themeB = validateTheme({
      ...DEFAULT_THEME,
      colors: {
        primary: '#14532d',
        secondary: '#166534',
        accent: '#ca8a04',
        background: '#f3faf4',
        text: '#14231a',
      },
      shape: { borderRadius: 14 },
      branding: {
        logoUrl: '/branding/demo/tenant-b-logo.svg',
        faviconUrl: '/branding/platform/favicon.svg',
        loginBackgroundUrl: null,
      },
    });

    const tenantA = await seedTenant(db, allPerms, {
      code: process.env.SEED_TENANT_CODE ?? 'dev',
      name: process.env.SEED_TENANT_NAME ?? 'Tenant A (USD / en-US)',
      email: (process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local').toLowerCase(),
      password: adminPassword,
      defaultLocale: 'en-US',
      timezone: 'America/New_York',
      locales: ['en-US', 'vi-VN', 'hi-IN'],
      currency: DEFAULT_CURRENCY_USD as unknown as Record<string, unknown>,
      theme: themeA as unknown as Record<string, unknown>,
    });

    const tenantB = await seedTenant(db, allPerms, {
      code: process.env.SEED_TENANT_B_CODE ?? 'devb',
      name: process.env.SEED_TENANT_B_NAME ?? 'Tenant B (VND / vi-VN)',
      email: (process.env.SEED_ADMIN_B_EMAIL ?? 'admin@tenant-b.local').toLowerCase(),
      password: adminPassword,
      defaultLocale: 'vi-VN',
      timezone: 'Asia/Ho_Chi_Minh',
      locales: ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'],
      currency: DEFAULT_CURRENCY_VND as unknown as Record<string, unknown>,
      theme: themeB as unknown as Record<string, unknown>,
    });

    await seedTenantInsurance(
      db,
      {
        tenantId: tenantA.tenant.id,
        userId: tenantA.adminId,
        currencies: ['USD', 'INR'],
        locales: ['en-US', 'vi-VN', 'hi-IN'],
        includeDrone: true,
      },
      platformInsurance,
    );

    await seedTenantInsurance(
      db,
      {
        tenantId: tenantB.tenant.id,
        userId: tenantB.adminId,
        currencies: ['VND', 'USD', 'CNY'],
        locales: ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'],
        includeDrone: false,
      },
      platformInsurance,
    );

    await seedTenantQuotes(db, {
      tenantId: tenantA.tenant.id,
      userId: tenantA.adminId,
      includeMotorAgeRule: true,
    });
    await seedTenantQuotes(db, {
      tenantId: tenantB.tenant.id,
      userId: tenantB.adminId,
      includeMotorAgeRule: true,
    });

    await seedPlatformPolicyTransactionTypes(db);

    await seedTenantReinsurance(db, {
      tenantId: tenantA.tenant.id,
      userId: tenantA.adminId,
      includeDrone: true,
      currencyCode: 'USD',
    });
    await seedTenantReinsurance(db, {
      tenantId: tenantB.tenant.id,
      userId: tenantB.adminId,
      includeDrone: false,
      currencyCode: 'VND',
    });

    await seedTenantClaims(db, { tenantId: tenantA.tenant.id });
    await seedTenantClaims(db, { tenantId: tenantB.tenant.id });
    await seedTenantFinance(db, {
      tenantId: tenantA.tenant.id,
      userId: tenantA.adminId,
      currencyCode: 'USD',
    });
    await seedTenantFinance(db, {
      tenantId: tenantB.tenant.id,
      userId: tenantB.adminId,
      currencyCode: 'VND',
    });
    await seedTenantDistribution(db, {
      tenantId: tenantA.tenant.id,
      userId: tenantA.adminId,
    });
    await seedTenantDistribution(db, {
      tenantId: tenantB.tenant.id,
      userId: tenantB.adminId,
    });
    await seedTenantDocuments(db, tenantA.tenant.id, tenantA.adminId);
    await seedTenantDocuments(db, tenantB.tenant.id, tenantB.adminId);
    await seedTenantWorkflows(db, tenantA.tenant.id, tenantA.adminId);
    await seedTenantWorkflows(db, tenantB.tenant.id, tenantB.adminId);
    await seedTenantNotifications(db, tenantA.tenant.id, tenantA.adminId);
    await seedTenantNotifications(db, tenantB.tenant.id, tenantB.adminId);

    await seedPhase19Onboarding(db);
    await seedPlatformOperator(
      db,
      (await db.select().from(permissions)) as Array<{
        id: string;
        resource: string;
        action: string;
      }>,
    );

    console.log('[seed] Phase 19 development bootstrap complete');
    console.log(`[seed] Tenant A: code=dev email=admin@insuranex.local (includes Documents + Workflows + Notifications)`);
    console.log(`[seed] Tenant B: code=devb email=admin@tenant-b.local`);
    console.log('[seed] Platform: code=platform email=platform@insuranex.local');
    console.log('[seed] Document templates + Workflows + Notifications + Onboarding templates seeded');
  } finally {
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error('[seed] failed', error);
  process.exitCode = 1;
});
