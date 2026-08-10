/**
 * Phase 19 — platform onboarding templates + platform operator tenant.
 */
import {
  SMALL_INSURER_GRAPH,
  STANDARD_INSURANCE_TENANT_GRAPH,
} from '@insuranex/tenant-engine';
import {
  createDb,
  permissions,
  rolePermissions,
  roles,
  tenantOnboardingTemplateVersions,
  tenantOnboardingTemplates,
  tenants,
  userRoles,
  users,
} from '@insuranex/database';
import * as bcrypt from 'bcryptjs';
import { and, eq, isNull } from 'drizzle-orm';
import { createHash } from 'node:crypto';

import { PLATFORM_ONLY_PERMISSION_KEYS } from '../common/permissions.catalog';

type Db = ReturnType<typeof createDb>;

function checksum(graph: unknown): string {
  return createHash('sha256').update(JSON.stringify(graph)).digest('hex');
}

async function upsertPublishedTemplate(
  db: Db,
  opts: {
    code: string;
    name: string;
    description: string;
    graph: { code: string; name: string; steps: unknown[] };
  },
) {
  let [tmpl] = await db
    .select()
    .from(tenantOnboardingTemplates)
    .where(
      and(eq(tenantOnboardingTemplates.code, opts.code), isNull(tenantOnboardingTemplates.tenantId)),
    )
    .limit(1);

  if (!tmpl) {
    [tmpl] = await db
      .insert(tenantOnboardingTemplates)
      .values({
        tenantId: null,
        code: opts.code,
        name: opts.name,
        description: opts.description,
        status: 'PUBLISHED',
        isSystem: true,
        currentVersionNumber: 1,
      })
      .returning();
  } else if (tmpl.status !== 'PUBLISHED') {
    await db
      .update(tenantOnboardingTemplates)
      .set({ status: 'PUBLISHED', isSystem: true, updatedAt: new Date() })
      .where(eq(tenantOnboardingTemplates.id, tmpl.id));
  }

  const [existingVer] = await db
    .select()
    .from(tenantOnboardingTemplateVersions)
    .where(
      and(
        eq(tenantOnboardingTemplateVersions.templateId, tmpl!.id),
        eq(tenantOnboardingTemplateVersions.versionNumber, 1),
      ),
    )
    .limit(1);

  if (!existingVer) {
    await db.insert(tenantOnboardingTemplateVersions).values({
      templateId: tmpl!.id,
      versionNumber: 1,
      status: 'PUBLISHED',
      graph: opts.graph,
      checksum: checksum(opts.graph),
      publishedAt: new Date(),
    });
    await db
      .update(tenantOnboardingTemplates)
      .set({ currentVersionNumber: 1, updatedAt: new Date() })
      .where(eq(tenantOnboardingTemplates.id, tmpl!.id));
  }

  return tmpl!;
}

export async function seedPhase19Onboarding(db: Db) {
  await upsertPublishedTemplate(db, {
    code: 'STANDARD_INSURANCE_TENANT',
    name: 'Standard Insurance Tenant',
    description: 'Full insurer onboarding checklist',
    graph: STANDARD_INSURANCE_TENANT_GRAPH,
  });
  await upsertPublishedTemplate(db, {
    code: 'SMALL_INSURER',
    name: 'Small Insurer',
    description: 'Lean onboarding with optional distribution/reinsurance',
    graph: SMALL_INSURER_GRAPH,
  });
  console.log('[seed] Phase 19 onboarding templates published');
}

export async function seedPlatformOperator(
  db: Db,
  allPerms: Array<{ id: string; resource: string; action: string }>,
) {
  const code = 'platform';
  let [tenant] = await db.select().from(tenants).where(eq(tenants.code, code)).limit(1);
  if (!tenant) {
    [tenant] = await db
      .insert(tenants)
      .values({
        code,
        name: 'InsuraNex Platform',
        displayName: 'InsuraNex Platform',
        status: 'ACTIVE',
      })
      .returning();
    console.log('[seed] created platform tenant');
  }

  let [role] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.tenantId, tenant!.id), eq(roles.code, 'PLATFORM_OPERATOR')))
    .limit(1);
  if (!role) {
    [role] = await db
      .insert(roles)
      .values({
        tenantId: tenant!.id,
        code: 'PLATFORM_OPERATOR',
        name: 'Platform Operator',
        description: 'Cross-tenant SaaS administration',
        status: 'ACTIVE',
      })
      .returning();
  }

  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role!.id));
  if (allPerms.length) {
    await db.insert(rolePermissions).values(
      allPerms.map((p) => ({
        tenantId: tenant!.id,
        roleId: role!.id,
        permissionId: p.id,
      })),
    );
  }

  const email = 'platform@insuranex.local';
  let [admin] = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenant!.id), eq(users.email, email)))
    .limit(1);
  if (!admin) {
    const passwordHash = await bcrypt.hash('PlatformAdmin!123', 12);
    [admin] = await db
      .insert(users)
      .values({
        tenantId: tenant!.id,
        email,
        passwordHash,
        firstName: 'Platform',
        lastName: 'Operator',
        status: 'ACTIVE',
      })
      .returning();
    await db.insert(userRoles).values({
      tenantId: tenant!.id,
      userId: admin!.id,
      roleId: role!.id,
    });
    console.log('[seed] platform operator: tenant=platform email=platform@insuranex.local');
  }

  return { tenant: tenant!, adminId: admin!.id };
}

/** Role permission set for regular tenants — strips platform-only keys. */
export function filterTenantAdminPermissions(
  allPerms: Array<{ id: string; resource: string; action: string }>,
) {
  return allPerms.filter((p) => !PLATFORM_ONLY_PERMISSION_KEYS.has(`${p.resource}:${p.action}`));
}

export { permissions };
