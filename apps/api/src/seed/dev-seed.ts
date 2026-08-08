/**
 * Development-only bootstrap seed (Phase 2–4).
 * Creates Tenant A / Tenant B with distinct experience themes, translations,
 * example fields, and Example Customer Form.
 * NEVER use default credentials in production.
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import * as bcrypt from 'bcryptjs';
import { checksumPayload } from '@insuranex/config-engine';
import {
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

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const PLATFORM_MESSAGES: Array<{ locale: string; key: string; value: string }> = [
  { locale: 'en-US', key: 'common.save', value: 'Save' },
  { locale: 'en-US', key: 'common.cancel', value: 'Cancel' },
  { locale: 'en-US', key: 'common.submit', value: 'Submit' },
  { locale: 'en-US', key: 'common.reset', value: 'Reset' },
  { locale: 'en-US', key: 'nav.platform', value: 'Platform' },
  { locale: 'en-US', key: 'nav.dashboard', value: 'Dashboard' },
  { locale: 'en-US', key: 'nav.configuration', value: 'Configuration' },
  { locale: 'en-US', key: 'nav.items', value: 'Items' },
  { locale: 'en-US', key: 'nav.fields', value: 'Field Library' },
  { locale: 'en-US', key: 'nav.forms', value: 'Forms' },
  { locale: 'en-US', key: 'nav.experience', value: 'Experience' },
  { locale: 'en-US', key: 'nav.security', value: 'Security' },
  { locale: 'en-US', key: 'nav.users', value: 'Users' },
  { locale: 'en-US', key: 'nav.roles', value: 'Roles' },
  { locale: 'en-US', key: 'nav.permissions', value: 'Permissions' },
  { locale: 'en-US', key: 'nav.logout', value: 'Logout' },
  { locale: 'en-US', key: 'validation.required', value: '{field} is required' },
  { locale: 'en-US', key: 'validation.invalid', value: 'Invalid value' },
  { locale: 'en-US', key: 'validation.minLength', value: '{field} is too short' },
  { locale: 'en-US', key: 'validation.maxLength', value: '{field} is too long' },
  { locale: 'en-US', key: 'validation.invalidFormat', value: '{field} has an invalid format' },
  { locale: 'en-US', key: 'validation.min', value: '{field} is below minimum' },
  { locale: 'en-US', key: 'validation.max', value: '{field} exceeds maximum' },
  { locale: 'en-US', key: 'resource.notFound', value: 'Resource not found' },
  { locale: 'en-US', key: 'auth.unauthorized', value: 'Unauthorized' },
  { locale: 'en-US', key: 'auth.forbidden', value: 'Forbidden' },
  { locale: 'en-US', key: 'resource.duplicate', value: 'Resource already exists' },
  { locale: 'en-US', key: 'config.invalidStatusTransition', value: 'Invalid status transition' },
  { locale: 'en-US', key: 'config.immutable', value: 'Configuration is immutable' },
  { locale: 'en-US', key: 'tenant.accessDenied', value: 'Tenant access denied' },
  { locale: 'en-US', key: 'user.created', value: 'User created successfully' },
  { locale: 'en-US', key: 'user.updated', value: 'User updated successfully' },
  { locale: 'en-US', key: 'form.created', value: 'Form created successfully' },
  { locale: 'en-US', key: 'form.updated', value: 'Form updated successfully' },
  { locale: 'en-US', key: 'experience.updated', value: 'Experience updated successfully' },
  { locale: 'en-US', key: 'field.example.customer.name.label', value: 'Customer Name' },
  { locale: 'en-US', key: 'field.example.customer.email.label', value: 'Email' },
  { locale: 'en-US', key: 'field.example.customer.dateOfBirth.label', value: 'Date of Birth' },
  { locale: 'en-US', key: 'field.example.amount.label', value: 'Amount' },
  { locale: 'en-US', key: 'field.example.customer.country.label', value: 'Country' },
  { locale: 'en-US', key: 'form.example.customer.section.main', value: 'Customer details' },
  { locale: 'en-US', key: 'form.example.customer.name', value: 'Example Customer Form' },

  { locale: 'vi-VN', key: 'common.save', value: 'Lưu' },
  { locale: 'vi-VN', key: 'common.cancel', value: 'Hủy' },
  { locale: 'vi-VN', key: 'common.submit', value: 'Gửi' },
  { locale: 'vi-VN', key: 'common.reset', value: 'Đặt lại' },
  { locale: 'vi-VN', key: 'nav.platform', value: 'Nền tảng' },
  { locale: 'vi-VN', key: 'nav.dashboard', value: 'Bảng điều khiển' },
  { locale: 'vi-VN', key: 'nav.configuration', value: 'Cấu hình' },
  { locale: 'vi-VN', key: 'nav.items', value: 'Mục' },
  { locale: 'vi-VN', key: 'nav.fields', value: 'Thư viện trường' },
  { locale: 'vi-VN', key: 'nav.forms', value: 'Biểu mẫu' },
  { locale: 'vi-VN', key: 'nav.experience', value: 'Trải nghiệm' },
  { locale: 'vi-VN', key: 'nav.security', value: 'Bảo mật' },
  { locale: 'vi-VN', key: 'nav.users', value: 'Người dùng' },
  { locale: 'vi-VN', key: 'nav.roles', value: 'Vai trò' },
  { locale: 'vi-VN', key: 'nav.permissions', value: 'Quyền' },
  { locale: 'vi-VN', key: 'nav.logout', value: 'Đăng xuất' },
  { locale: 'vi-VN', key: 'validation.required', value: '{field} là bắt buộc' },
  { locale: 'vi-VN', key: 'validation.invalid', value: 'Giá trị không hợp lệ' },
  { locale: 'vi-VN', key: 'validation.minLength', value: '{field} quá ngắn' },
  { locale: 'vi-VN', key: 'validation.maxLength', value: '{field} quá dài' },
  { locale: 'vi-VN', key: 'validation.invalidFormat', value: '{field} không đúng định dạng' },
  { locale: 'vi-VN', key: 'validation.min', value: '{field} nhỏ hơn giá trị tối thiểu' },
  { locale: 'vi-VN', key: 'validation.max', value: '{field} vượt quá giá trị tối đa' },
  { locale: 'vi-VN', key: 'resource.notFound', value: 'Không tìm thấy tài nguyên' },
  { locale: 'vi-VN', key: 'auth.unauthorized', value: 'Chưa xác thực' },
  { locale: 'vi-VN', key: 'auth.forbidden', value: 'Bị từ chối' },
  { locale: 'vi-VN', key: 'resource.duplicate', value: 'Tài nguyên đã tồn tại' },
  { locale: 'vi-VN', key: 'config.invalidStatusTransition', value: 'Chuyển trạng thái không hợp lệ' },
  { locale: 'vi-VN', key: 'config.immutable', value: 'Cấu hình không thể thay đổi' },
  { locale: 'vi-VN', key: 'tenant.accessDenied', value: 'Từ chối truy cập tenant' },
  { locale: 'vi-VN', key: 'user.created', value: 'Đã tạo người dùng' },
  { locale: 'vi-VN', key: 'user.updated', value: 'Đã cập nhật người dùng' },
  { locale: 'vi-VN', key: 'form.created', value: 'Đã tạo biểu mẫu' },
  { locale: 'vi-VN', key: 'form.updated', value: 'Đã cập nhật biểu mẫu' },
  { locale: 'vi-VN', key: 'experience.updated', value: 'Đã cập nhật trải nghiệm' },
  { locale: 'vi-VN', key: 'field.example.customer.name.label', value: 'Tên khách hàng' },
  { locale: 'vi-VN', key: 'field.example.customer.email.label', value: 'Email' },
  { locale: 'vi-VN', key: 'field.example.customer.dateOfBirth.label', value: 'Ngày sinh' },
  { locale: 'vi-VN', key: 'field.example.amount.label', value: 'Số tiền' },
  { locale: 'vi-VN', key: 'field.example.customer.country.label', value: 'Quốc gia' },
  { locale: 'vi-VN', key: 'form.example.customer.section.main', value: 'Chi tiết khách hàng' },
  { locale: 'vi-VN', key: 'form.example.customer.name', value: 'Biểu mẫu khách hàng ví dụ' },

  { locale: 'zh-CN', key: 'common.save', value: '保存' },
  { locale: 'zh-CN', key: 'common.cancel', value: '取消' },
  { locale: 'zh-CN', key: 'common.submit', value: '提交' },
  { locale: 'zh-CN', key: 'common.reset', value: '重置' },
  { locale: 'zh-CN', key: 'nav.platform', value: '平台' },
  { locale: 'zh-CN', key: 'nav.dashboard', value: '仪表盘' },
  { locale: 'zh-CN', key: 'nav.configuration', value: '配置' },
  { locale: 'zh-CN', key: 'nav.items', value: '项目' },
  { locale: 'zh-CN', key: 'nav.fields', value: '字段库' },
  { locale: 'zh-CN', key: 'nav.forms', value: '表单' },
  { locale: 'zh-CN', key: 'nav.experience', value: '体验' },
  { locale: 'zh-CN', key: 'nav.security', value: '安全' },
  { locale: 'zh-CN', key: 'nav.users', value: '用户' },
  { locale: 'zh-CN', key: 'nav.roles', value: '角色' },
  { locale: 'zh-CN', key: 'nav.permissions', value: '权限' },
  { locale: 'zh-CN', key: 'nav.logout', value: '退出' },
  { locale: 'zh-CN', key: 'validation.required', value: '{field}为必填项' },
  { locale: 'zh-CN', key: 'validation.invalid', value: '无效值' },
  { locale: 'zh-CN', key: 'validation.minLength', value: '{field}过短' },
  { locale: 'zh-CN', key: 'validation.maxLength', value: '{field}过长' },
  { locale: 'zh-CN', key: 'validation.invalidFormat', value: '{field}格式无效' },
  { locale: 'zh-CN', key: 'validation.min', value: '{field}低于最小值' },
  { locale: 'zh-CN', key: 'validation.max', value: '{field}超过最大值' },
  { locale: 'zh-CN', key: 'resource.notFound', value: '未找到资源' },
  { locale: 'zh-CN', key: 'auth.unauthorized', value: '未授权' },
  { locale: 'zh-CN', key: 'auth.forbidden', value: '禁止访问' },
  { locale: 'zh-CN', key: 'resource.duplicate', value: '资源已存在' },
  { locale: 'zh-CN', key: 'config.invalidStatusTransition', value: '无效的状态转换' },
  { locale: 'zh-CN', key: 'config.immutable', value: '配置不可变' },
  { locale: 'zh-CN', key: 'tenant.accessDenied', value: '租户访问被拒绝' },
  { locale: 'zh-CN', key: 'user.created', value: '用户创建成功' },
  { locale: 'zh-CN', key: 'user.updated', value: '用户更新成功' },
  { locale: 'zh-CN', key: 'form.created', value: '表单创建成功' },
  { locale: 'zh-CN', key: 'form.updated', value: '表单更新成功' },
  { locale: 'zh-CN', key: 'experience.updated', value: '体验更新成功' },
  { locale: 'zh-CN', key: 'field.example.customer.name.label', value: '客户姓名' },
  { locale: 'zh-CN', key: 'field.example.customer.email.label', value: '电子邮件' },
  { locale: 'zh-CN', key: 'field.example.customer.dateOfBirth.label', value: '出生日期' },
  { locale: 'zh-CN', key: 'field.example.amount.label', value: '金额' },
  { locale: 'zh-CN', key: 'field.example.customer.country.label', value: '国家' },
  { locale: 'zh-CN', key: 'form.example.customer.section.main', value: '客户详情' },
  { locale: 'zh-CN', key: 'form.example.customer.name', value: '示例客户表单' },
];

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
    }
  }
}

async function seedTenant(
  db: Db,
  allPerms: Array<{ id: string }>,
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
  if (allPerms.length) {
    await db.insert(rolePermissions).values(
      allPerms.map((p) => ({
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
  return tenant;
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
    },
    options: [
      { value: 'US', label: 'United States' },
      { value: 'VN', label: 'Vietnam' },
      { value: 'CN', label: 'China' },
    ],
  });

  const formCode = 'example.customer.form';
  const existingForm = await db
    .select()
    .from(configurationItems)
    .where(
      and(
        eq(configurationItems.tenantId, tenantId),
        eq(configurationItems.componentType, 'FORM'),
        eq(configurationItems.code, formCode),
      ),
    )
    .limit(1);
  if (existingForm[0]) return;

  const schema = {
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
  };

  const [item] = await db
    .insert(configurationItems)
    .values({
      tenantId,
      scope: 'TENANT',
      componentType: 'FORM',
      code: formCode,
      name: 'Example Customer Form',
      description: 'Phase 4 generic demonstration form',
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
    payload: schema,
    checksum: checksumPayload(schema),
    createdBy: userId,
    publishedBy: userId,
    publishedAt: new Date(),
  });

  // Mutable draft for Scenario D demos
  await db.insert(configurationVersions).values({
    tenantId,
    configurationItemId: item.id,
    versionNumber: 2,
    status: 'DRAFT',
    payload: schema,
    checksum: checksumPayload(schema),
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
        logoUrl: 'https://cdn.example.com/tenant-a-logo.svg',
        faviconUrl: null,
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
        logoUrl: 'https://cdn.example.com/tenant-b-logo.svg',
        faviconUrl: null,
        loginBackgroundUrl: null,
      },
    });

    await seedTenant(db, allPerms, {
      code: process.env.SEED_TENANT_CODE ?? 'dev',
      name: process.env.SEED_TENANT_NAME ?? 'Tenant A (USD / en-US)',
      email: (process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local').toLowerCase(),
      password: adminPassword,
      defaultLocale: 'en-US',
      timezone: 'America/New_York',
      locales: ['en-US', 'vi-VN', 'zh-CN'],
      currency: DEFAULT_CURRENCY_USD as unknown as Record<string, unknown>,
      theme: themeA as unknown as Record<string, unknown>,
    });

    await seedTenant(db, allPerms, {
      code: process.env.SEED_TENANT_B_CODE ?? 'devb',
      name: process.env.SEED_TENANT_B_NAME ?? 'Tenant B (VND / vi-VN)',
      email: (process.env.SEED_ADMIN_B_EMAIL ?? 'admin@tenant-b.local').toLowerCase(),
      password: adminPassword,
      defaultLocale: 'vi-VN',
      timezone: 'Asia/Ho_Chi_Minh',
      locales: ['en-US', 'vi-VN', 'zh-CN'],
      currency: DEFAULT_CURRENCY_VND as unknown as Record<string, unknown>,
      theme: themeB as unknown as Record<string, unknown>,
    });

    console.log('[seed] Phase 4 development bootstrap complete');
    console.log(`[seed] Tenant A: code=dev email=admin@insuranex.local`);
    console.log(`[seed] Tenant B: code=devb email=admin@tenant-b.local`);
  } finally {
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error('[seed] failed', error);
  process.exitCode = 1;
});
