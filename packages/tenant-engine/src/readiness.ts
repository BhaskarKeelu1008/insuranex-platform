/**
 * Tenant readiness checks — orchestration over existing domain tables.
 * Does not expose SQL errors; returns stable message codes.
 */
import {
  accountingPeriods,
  chartOfAccounts,
  configurationItems,
  documentTemplates,
  insuranceLobs,
  insuranceProducts,
  notificationDefinitions,
  roles,
  tenantExperience,
  tenantLocales,
  tenants,
  users,
  workflowDefinitions,
  type Database,
} from '@insuranex/database';
import { and, eq, sql } from 'drizzle-orm';

export type ReadinessCheckStatus = 'PASS' | 'FAIL' | 'SKIP' | 'WARN';

export type ReadinessCheck = {
  code: string;
  category: string;
  status: ReadinessCheckStatus;
  required: boolean;
  messageCode?: string;
};

export type TenantReadinessResult = {
  ready: boolean;
  checks: ReadinessCheck[];
};

export type ReadinessPolicy = {
  /** Step codes that must PASS for activation (from template required steps). */
  requiredChecks?: string[];
};

const DEFAULT_REQUIRED = [
  'TENANT_PROFILE',
  'BRANDING',
  'LOCALIZATION',
  'CURRENCY',
  'ADMIN_USER',
  'ROLES',
  'LOB',
  'PRODUCT',
  'FORMS',
  'WORKFLOW',
  'DOCUMENTS',
  'NOTIFICATIONS',
  'FINANCE',
];

export async function checkTenantReadiness(
  db: Database,
  tenantId: string,
  policy?: ReadinessPolicy,
): Promise<TenantReadinessResult> {
  const required = new Set(policy?.requiredChecks?.length ? policy.requiredChecks : DEFAULT_REQUIRED);
  const checks: ReadinessCheck[] = [];

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  checks.push({
    code: 'TENANT_PROFILE',
    category: 'Identity',
    required: required.has('TENANT_PROFILE'),
    status: tenant && tenant.name && tenant.code ? 'PASS' : 'FAIL',
    messageCode: tenant ? undefined : 'TENANT_PROFILE_REQUIRED',
  });

  const [exp] = await db
    .select()
    .from(tenantExperience)
    .where(eq(tenantExperience.tenantId, tenantId))
    .limit(1);
  const theme = (exp?.theme ?? {}) as { branding?: { logoUrl?: string | null }; colors?: { primary?: string } };
  checks.push({
    code: 'BRANDING',
    category: 'Experience',
    required: required.has('BRANDING'),
    status: theme.branding?.logoUrl || theme.colors?.primary ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_BRANDING_REQUIRED',
  });

  const locales = await db
    .select()
    .from(tenantLocales)
    .where(and(eq(tenantLocales.tenantId, tenantId), eq(tenantLocales.enabled, true)));
  checks.push({
    code: 'LOCALIZATION',
    category: 'Experience',
    required: required.has('LOCALIZATION'),
    status: locales.length > 0 || Boolean(exp?.defaultLocale) ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_LOCALE_REQUIRED',
  });

  const currency = (exp?.currency ?? {}) as { code?: string; currencyCode?: string };
  checks.push({
    code: 'CURRENCY',
    category: 'Experience',
    required: required.has('CURRENCY'),
    status: currency.code || currency.currencyCode ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_CURRENCY_REQUIRED',
  });

  const [adminCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.status, 'ACTIVE')));
  checks.push({
    code: 'ADMIN_USER',
    category: 'Identity',
    required: required.has('ADMIN_USER'),
    status: Number(adminCount?.n ?? 0) > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_ADMIN_REQUIRED',
  });

  const roleRows = await db.select().from(roles).where(eq(roles.tenantId, tenantId)).limit(1);
  checks.push({
    code: 'ROLES',
    category: 'Identity',
    required: required.has('ROLES'),
    status: roleRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_ROLES_REQUIRED',
  });

  const lobRows = await db
    .select()
    .from(insuranceLobs)
    .where(eq(insuranceLobs.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'LOB',
    category: 'Insurance',
    required: required.has('LOB'),
    status: lobRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_LOB_REQUIRED',
  });

  const productRows = await db
    .select()
    .from(insuranceProducts)
    .where(eq(insuranceProducts.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'PRODUCT',
    category: 'Insurance',
    required: required.has('PRODUCT'),
    status: productRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_PRODUCT_REQUIRED',
  });

  const formRows = await db
    .select()
    .from(configurationItems)
    .where(
      and(
        eq(configurationItems.tenantId, tenantId),
        eq(configurationItems.componentType, 'FORM'),
      ),
    )
    .limit(1);
  checks.push({
    code: 'FORMS',
    category: 'Insurance',
    required: required.has('FORMS'),
    status: formRows.length > 0 ? 'PASS' : 'WARN',
    messageCode: 'TENANT_FORMS_RECOMMENDED',
  });

  const wfRows = await db
    .select()
    .from(workflowDefinitions)
    .where(eq(workflowDefinitions.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'WORKFLOW',
    category: 'Operations',
    required: required.has('WORKFLOW'),
    status: wfRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_WORKFLOW_REQUIRED',
  });

  const docRows = await db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'DOCUMENTS',
    category: 'Operations',
    required: required.has('DOCUMENTS'),
    status: docRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_DOCUMENTS_REQUIRED',
  });

  const notifRows = await db
    .select()
    .from(notificationDefinitions)
    .where(eq(notificationDefinitions.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'NOTIFICATIONS',
    category: 'Operations',
    required: required.has('NOTIFICATIONS'),
    status: notifRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_NOTIFICATIONS_REQUIRED',
  });

  const coaRows = await db
    .select()
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.tenantId, tenantId))
    .limit(1);
  const periodRows = await db
    .select()
    .from(accountingPeriods)
    .where(eq(accountingPeriods.tenantId, tenantId))
    .limit(1);
  checks.push({
    code: 'FINANCE',
    category: 'Finance',
    required: required.has('FINANCE'),
    status: coaRows.length > 0 && periodRows.length > 0 ? 'PASS' : 'FAIL',
    messageCode: 'TENANT_FINANCE_REQUIRED',
  });

  // Optional domains — WARN only
  checks.push({
    code: 'DISTRIBUTION',
    category: 'Distribution',
    required: false,
    status: 'SKIP',
  });
  checks.push({
    code: 'REINSURANCE',
    category: 'Reinsurance',
    required: false,
    status: 'SKIP',
  });

  const ready = checks
    .filter((c) => c.required)
    .every((c) => c.status === 'PASS' || c.status === 'WARN');

  // Normalize: required FAIL blocks readiness; WARN on required forms still allows if we treat WARN as non-blocking for optional-ish required
  const blocking = checks.filter((c) => c.required && c.status === 'FAIL');
  return { ready: blocking.length === 0 && ready, checks };
}
