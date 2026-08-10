import { Inject, Injectable } from '@nestjs/common';
import {
  STANDARD_INSURANCE_TENANT_GRAPH,
  areDependenciesMet,
  assertConfigurationPackageSafe,
  buildEmptyConfigurationPackage,
  canTenantLogin,
  canTransitionTenantStatus,
  checkTenantReadiness,
  computeProgressPercent,
  generateInvitationToken,
  hashInvitationToken,
  invitationExpiresAt,
  normalizeTenantCode,
  resolveOnboardingSetupPath,
  validateConfigurationPackage,
  ROLE_TEMPLATES,
  type ConfigurationPackagePayload,
  type OnboardingTemplateGraph,
} from '@insuranex/tenant-engine';
import {
  DEFAULT_CURRENCY_USD,
  DEFAULT_THEME,
  validateTheme,
} from '@insuranex/experience-engine';
import {
  documentTemplateVersions,
  documentTemplates,
  documentTypes,
  insuranceLobs,
  insuranceProducts,
  notificationDefinitionVersions,
  notificationDefinitions,
  permissions,
  rolePermissions,
  roles,
  tenantExperience,
  tenantLocales,
  tenantConfigurationPackages,
  tenantInvitations,
  tenantOnboardingSteps,
  tenantOnboardingTemplateVersions,
  tenantOnboardingTemplates,
  tenantOnboardings,
  tenants,
  userRoles,
  users,
  workflowDefinitions,
  workflowVersions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { and, asc, count, desc, eq, isNull, or } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import {
  PLATFORM_ONLY_PERMISSION_KEYS,
} from '../common/permissions.catalog';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type {
  AcceptInvitationDto,
  CloneConfigDto,
  CloneOnboardingTemplateDto,
  CreateInvitationDto,
  CreateTenantDto,
  ImportPackageDto,
  SkipStepDto,
  UpdateTenantDto,
} from './tenants.dto';

@Injectable()
export class TenantsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  // ── Platform dashboard ────────────────────────────────────

  async platformDashboard() {
    this.requirePlatformAdmin();
    const rows = await this.db
      .select({ status: tenants.status, value: count() })
      .from(tenants)
      .groupBy(tenants.status);
    const by: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      by[r.status] = Number(r.value);
      total += Number(r.value);
    }
    const [onboardingActive] = await this.db
      .select({ value: count() })
      .from(tenantOnboardings)
      .where(eq(tenantOnboardings.status, 'IN_PROGRESS'));
    return {
      total,
      active: by.ACTIVE ?? 0,
      provisioning: by.PROVISIONING ?? 0,
      suspended: by.SUSPENDED ?? 0,
      deactivated: (by.DEACTIVATED ?? 0) + (by.INACTIVE ?? 0),
      onboarding: Number(onboardingActive?.value ?? 0),
    };
  }

  async listTenants(query?: { page?: string | number; pageSize?: string | number; status?: string }) {
    this.requirePlatformAdmin();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [];
    if (query?.status) filters.push(eq(tenants.status, query.status as never));
    const where = filters.length ? and(...filters) : undefined;
    const [totalRow] = await this.db.select({ value: count() }).from(tenants).where(where);
    const items = await this.db
      .select()
      .from(tenants)
      .where(where)
      .orderBy(asc(tenants.code))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, Number(totalRow?.value ?? 0)) };
  }

  async getTenant(id: string) {
    const tenant = await this.requireTenantAccess(id);
    const [onboarding] = await this.db
      .select()
      .from(tenantOnboardings)
      .where(eq(tenantOnboardings.tenantId, id))
      .limit(1);
    const readiness = await this.getReadiness(id);
    return { tenant, onboarding: onboarding ?? null, readiness };
  }

  async createTenant(dto: CreateTenantDto) {
    this.requirePlatformAdmin();
    RequestContext.requirePrincipal();
    const code = normalizeTenantCode(dto.code);
    if (code.length < 2) throw new AppError('TENANT_CODE_INVALID', 'Invalid tenant code', 400);

    const [existing] = await this.db.select().from(tenants).where(eq(tenants.code, code)).limit(1);
    if (existing) throw new AppError('TENANT_CODE_TAKEN', 'Tenant code already exists', 409);

    const result = await this.db.transaction(async (tx) => {
      const [tenant] = await tx
        .insert(tenants)
        .values({
          code,
          name: dto.name,
          displayName: dto.displayName ?? dto.name,
          legalName: dto.legalName ?? null,
          contactEmail: dto.contactEmail?.toLowerCase() ?? null,
          contactPhone: dto.contactPhone ?? null,
          countryCode: dto.countryCode ?? null,
          address: dto.address ?? null,
          website: dto.website ?? null,
          status: 'PROVISIONING',
        })
        .returning();

      const theme = validateTheme({
        ...DEFAULT_THEME,
        branding: { ...DEFAULT_THEME.branding, logoUrl: null },
      });
      await tx.insert(tenantExperience).values({
        tenantId: tenant!.id,
        defaultLocale: dto.defaultLocale ?? 'en-US',
        timezone: dto.timezone ?? 'UTC',
        currency: {
          ...(DEFAULT_CURRENCY_USD as object),
          code: dto.currencyCode ?? 'USD',
        } as Record<string, unknown>,
        theme: theme as unknown as Record<string, unknown>,
      });
      await tx.insert(tenantLocales).values({
        tenantId: tenant!.id,
        locale: dto.defaultLocale ?? 'en-US',
        enabled: true,
      });

      // Seed TENANT_ADMIN role — exclude platform-only permissions
      const [role] = await tx
        .insert(roles)
        .values({
          tenantId: tenant!.id,
          code: 'TENANT_ADMIN',
          name: 'Tenant Administrator',
          description: 'Full tenant administration',
          status: 'ACTIVE',
        })
        .returning();
      const allPerms = await tx.select().from(permissions);
      const tenantPerms = allPerms.filter(
        (p) => !PLATFORM_ONLY_PERMISSION_KEYS.has(`${p.resource}:${p.action}`),
      );
      if (tenantPerms.length) {
        await tx.insert(rolePermissions).values(
          tenantPerms.map((p) => ({
            tenantId: tenant!.id,
            roleId: role!.id,
            permissionId: p.id,
          })),
        );
      }

      // Optional role templates (empty permission sets — customize later)
      for (const tpl of ROLE_TEMPLATES) {
        if (tpl.code === 'TENANT_ADMIN') continue;
        await tx.insert(roles).values({
          tenantId: tenant!.id,
          code: tpl.code,
          name: tpl.name,
          description: tpl.description,
          status: 'ACTIVE',
        });
      }

      let adminUserId: string | null = null;
      if (dto.admin) {
        const passwordHash = await bcrypt.hash(dto.admin.password, 12);
        const [admin] = await tx
          .insert(users)
          .values({
            tenantId: tenant!.id,
            email: dto.admin.email.toLowerCase(),
            passwordHash,
            firstName: dto.admin.firstName,
            lastName: dto.admin.lastName,
            status: 'ACTIVE',
          })
          .returning();
        adminUserId = admin!.id;
        await tx.insert(userRoles).values({
          tenantId: tenant!.id,
          userId: admin!.id,
          roleId: role!.id,
        });
      }

      return { tenant: tenant!, adminUserId, roleId: role!.id };
    });

    await this.audit.write({
      action: 'TENANT_CREATED',
      resourceType: 'TENANT',
      resourceId: result.tenant.id,
      result: 'SUCCESS',
      metadata: { code },
    });

    // Start onboarding (best-effort outside create TX so template missing doesn't roll back tenant)
    try {
      await this.startOnboarding(result.tenant.id, dto.templateCode ?? 'STANDARD_INSURANCE_TENANT');
    } catch {
      // template may be seeded later
    }

    return this.getTenant(result.tenant.id);
  }

  async updateTenant(id: string, dto: UpdateTenantDto) {
    const tenant = await this.requireTenantAccess(id, true);
    if (dto.expectedVersion != null && dto.expectedVersion !== tenant.versionNumber) {
      throw new AppError('TENANT_VERSION_CONFLICT', 'Tenant was modified concurrently', 409);
    }
    const [row] = await this.db
      .update(tenants)
      .set({
        name: dto.name ?? tenant.name,
        displayName: dto.displayName === undefined ? tenant.displayName : dto.displayName,
        legalName: dto.legalName === undefined ? tenant.legalName : dto.legalName,
        registrationNumber:
          dto.registrationNumber === undefined ? tenant.registrationNumber : dto.registrationNumber,
        contactEmail: dto.contactEmail === undefined ? tenant.contactEmail : dto.contactEmail,
        contactPhone: dto.contactPhone === undefined ? tenant.contactPhone : dto.contactPhone,
        countryCode: dto.countryCode === undefined ? tenant.countryCode : dto.countryCode,
        address: dto.address === undefined ? tenant.address : dto.address,
        website: dto.website === undefined ? tenant.website : dto.website,
        versionNumber: tenant.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(tenants.id, id), eq(tenants.versionNumber, tenant.versionNumber)))
      .returning();
    if (!row) throw new AppError('TENANT_VERSION_CONFLICT', 'Tenant was modified concurrently', 409);
    await this.audit.write({
      action: 'TENANT_UPDATED',
      resourceType: 'TENANT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row;
  }

  async activateTenant(id: string) {
    const tenant = await this.requireTenantAccess(id, true);
    if (!canTransitionTenantStatus(tenant.status, 'ACTIVE')) {
      throw new AppError('TENANT_INVALID_TRANSITION', `Cannot activate from ${tenant.status}`, 409);
    }
    const readiness = await this.getReadiness(id);
    if (!readiness.ready) {
      throw new AppError('TENANT_NOT_READY', 'Tenant readiness checks failed', 409, { readiness });
    }

    const [row] = await this.db
      .update(tenants)
      .set({
        status: 'ACTIVE',
        activatedAt: new Date(),
        versionNumber: tenant.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tenants.id, id),
          eq(tenants.versionNumber, tenant.versionNumber),
          eq(tenants.status, tenant.status as never),
        ),
      )
      .returning();
    if (!row) throw new AppError('TENANT_VERSION_CONFLICT', 'Activation conflict', 409);

    await this.db
      .update(tenantOnboardings)
      .set({
        status: 'COMPLETED',
        progressPercent: 100,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(tenantOnboardings.tenantId, id));

    await this.audit.write({
      action: 'TENANT_ACTIVATED',
      resourceType: 'TENANT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row;
  }

  async suspendTenant(id: string) {
    const tenant = await this.requireTenantAccess(id, true);
    if (!canTransitionTenantStatus(tenant.status, 'SUSPENDED')) {
      throw new AppError('TENANT_INVALID_TRANSITION', `Cannot suspend from ${tenant.status}`, 409);
    }
    const [row] = await this.db
      .update(tenants)
      .set({
        status: 'SUSPENDED',
        suspendedAt: new Date(),
        versionNumber: tenant.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(tenants.id, id), eq(tenants.versionNumber, tenant.versionNumber)))
      .returning();
    if (!row) throw new AppError('TENANT_VERSION_CONFLICT', 'Suspension conflict', 409);
    await this.audit.write({
      action: 'TENANT_SUSPENDED',
      resourceType: 'TENANT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row;
  }

  async deactivateTenant(id: string) {
    const tenant = await this.requireTenantAccess(id, true);
    if (!canTransitionTenantStatus(tenant.status, 'DEACTIVATED')) {
      throw new AppError('TENANT_INVALID_TRANSITION', `Cannot deactivate from ${tenant.status}`, 409);
    }
    const [row] = await this.db
      .update(tenants)
      .set({
        status: 'DEACTIVATED',
        deactivatedAt: new Date(),
        versionNumber: tenant.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(tenants.id, id), eq(tenants.versionNumber, tenant.versionNumber)))
      .returning();
    if (!row) throw new AppError('TENANT_VERSION_CONFLICT', 'Deactivation conflict', 409);
    await this.audit.write({
      action: 'TENANT_DEACTIVATED',
      resourceType: 'TENANT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row;
  }

  // ── Onboarding ────────────────────────────────────────────

  async getOnboarding(tenantId: string) {
    await this.requireTenantAccess(tenantId);
    const [onboarding] = await this.db
      .select()
      .from(tenantOnboardings)
      .where(eq(tenantOnboardings.tenantId, tenantId))
      .limit(1);
    if (!onboarding) return { onboarding: null, steps: [] };
    const steps = await this.db
      .select()
      .from(tenantOnboardingSteps)
      .where(eq(tenantOnboardingSteps.onboardingId, onboarding.id))
      .orderBy(asc(tenantOnboardingSteps.sortOrder));
    return {
      onboarding,
      steps: steps.map((s) => ({
        ...s,
        setupPath: resolveOnboardingSetupPath(s.setupRouteKey, tenantId),
      })),
    };
  }

  async startOnboarding(tenantId: string, templateCode = 'STANDARD_INSURANCE_TENANT') {
    await this.requireTenantAccess(tenantId, true);
    const { userId } = RequestContext.requirePrincipal();
    const [existing] = await this.db
      .select()
      .from(tenantOnboardings)
      .where(eq(tenantOnboardings.tenantId, tenantId))
      .limit(1);
    if (existing) return this.getOnboarding(tenantId);

    const template = await this.resolvePublishedTemplate(templateCode);
    const graph = (template.version.graph ?? {}) as OnboardingTemplateGraph;
    const steps =
      graph.steps?.length > 0 ? graph.steps : STANDARD_INSURANCE_TENANT_GRAPH.steps;

    const onboarding = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(tenantOnboardings)
        .values({
          tenantId,
          templateId: template.definition.id || null,
          templateVersionId: template.version.id || null,
          status: 'IN_PROGRESS',
          currentStepCode: steps[0]?.code ?? null,
          progressPercent: 0,
          startedAt: new Date(),
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      await tx.insert(tenantOnboardingSteps).values(
        steps.map((s) => ({
          tenantId,
          onboardingId: row!.id,
          stepCode: s.code,
          name: s.name,
          description: s.description ?? null,
          category: s.category,
          sortOrder: s.order,
          required: s.required,
          status: 'NOT_STARTED' as const,
          dependsOn: s.dependsOn,
          setupRouteKey: s.setupRouteKey ?? null,
        })),
      );
      return row!;
    });

    await this.audit.write({
      action: 'ONBOARDING_STARTED',
      resourceType: 'TENANT_ONBOARDING',
      resourceId: onboarding.id,
      result: 'SUCCESS',
      metadata: {
        tenantId,
        templateVersionId: template.version.id || 'bootstrap-standard',
      },
    });
    return this.getOnboarding(tenantId);
  }

  async completeStep(tenantId: string, stepCode: string) {
    await this.requireTenantAccess(tenantId, true);
    const { userId } = RequestContext.requirePrincipal();
    const data = await this.getOnboarding(tenantId);
    if (!data.onboarding) throw new AppError('ONBOARDING_NOT_FOUND', 'Onboarding not started', 404);
    const step = data.steps.find((s) => s.stepCode === stepCode);
    if (!step) throw new AppError('ONBOARDING_STEP_NOT_FOUND', 'Step not found', 404);

    const byCode = new Map(data.steps.map((s) => [s.stepCode, s]));
    if (!areDependenciesMet({ dependsOn: (step.dependsOn as string[]) ?? [] }, byCode)) {
      throw new AppError('ONBOARDING_STEP_BLOCKED', 'Dependencies not met', 409, {
        dependsOn: step.dependsOn,
      });
    }

    await this.db
      .update(tenantOnboardingSteps)
      .set({
        status: 'COMPLETED',
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(tenantOnboardingSteps.id, step.id));

    const refreshed = await this.recomputeOnboardingProgress(tenantId, userId);
    await this.audit.write({
      action: 'ONBOARDING_STEP_COMPLETED',
      resourceType: 'TENANT_ONBOARDING_STEP',
      resourceId: step.id,
      result: 'SUCCESS',
      metadata: { stepCode },
    });
    return refreshed;
  }

  async skipStep(tenantId: string, stepCode: string, dto: SkipStepDto) {
    await this.requireTenantAccess(tenantId, true);
    const principal = RequestContext.requirePrincipal();
    if (!principal.permissions.includes('ONBOARDING:OVERRIDE') && !this.isPlatformAdmin(principal)) {
      // optional steps can be skipped without override
    }
    const data = await this.getOnboarding(tenantId);
    if (!data.onboarding) throw new AppError('ONBOARDING_NOT_FOUND', 'Onboarding not started', 404);
    const step = data.steps.find((s) => s.stepCode === stepCode);
    if (!step) throw new AppError('ONBOARDING_STEP_NOT_FOUND', 'Step not found', 404);
    if (step.required && !principal.permissions.includes('ONBOARDING:OVERRIDE')) {
      throw new AppError('ONBOARDING_STEP_REQUIRED', 'Required step cannot be skipped', 403);
    }

    await this.db
      .update(tenantOnboardingSteps)
      .set({
        status: 'SKIPPED',
        skippedAt: new Date(),
        skippedBy: principal.userId,
        skipReason: dto.reason ?? null,
        updatedAt: new Date(),
      })
      .where(eq(tenantOnboardingSteps.id, step.id));

    await this.audit.write({
      action: 'ONBOARDING_STEP_SKIPPED',
      resourceType: 'TENANT_ONBOARDING_STEP',
      resourceId: step.id,
      result: 'SUCCESS',
      metadata: { stepCode, reason: dto.reason },
    });
    return this.recomputeOnboardingProgress(tenantId, principal.userId);
  }

  async completeOnboarding(tenantId: string) {
    await this.requireTenantAccess(tenantId, true);
    const data = await this.getOnboarding(tenantId);
    if (!data.onboarding) throw new AppError('ONBOARDING_NOT_FOUND', 'Onboarding not started', 404);
    const incomplete = data.steps.filter(
      (s) => s.required && s.status !== 'COMPLETED' && s.status !== 'SKIPPED',
    );
    if (incomplete.length) {
      throw new AppError('ONBOARDING_INCOMPLETE', 'Required steps remain', 409, {
        incomplete: incomplete.map((s) => s.stepCode),
      });
    }
    await this.db
      .update(tenantOnboardings)
      .set({
        status: 'READY',
        progressPercent: 100,
        updatedAt: new Date(),
      })
      .where(eq(tenantOnboardings.id, data.onboarding.id));
    await this.audit.write({
      action: 'ONBOARDING_COMPLETED',
      resourceType: 'TENANT_ONBOARDING',
      resourceId: data.onboarding.id,
      result: 'SUCCESS',
    });
    return this.getOnboarding(tenantId);
  }

  async getReadiness(tenantId: string) {
    await this.requireTenantAccess(tenantId);
    const onboarding = await this.getOnboarding(tenantId);
    const requiredChecks = onboarding.steps
      .filter((s) => s.required)
      .map((s) => s.stepCode)
      // Map USERS step → ADMIN_USER readiness check code
      .map((code) => (code === 'USERS' ? 'ADMIN_USER' : code))
      .filter((code) => code !== 'VALIDATION' && code !== 'ACTIVATE' && code !== 'FIELDS' && code !== 'RULES');
    return checkTenantReadiness(this.db, tenantId, {
      requiredChecks: requiredChecks.length ? requiredChecks : undefined,
    });
  }

  // ── Templates ─────────────────────────────────────────────

  async listTemplates() {
    const items = await this.db
      .select()
      .from(tenantOnboardingTemplates)
      .where(or(isNull(tenantOnboardingTemplates.tenantId), eq(tenantOnboardingTemplates.isSystem, true)))
      .orderBy(asc(tenantOnboardingTemplates.code));
    return { items };
  }

  async getTemplate(id: string) {
    const [def] = await this.db
      .select()
      .from(tenantOnboardingTemplates)
      .where(eq(tenantOnboardingTemplates.id, id))
      .limit(1);
    if (!def) throw new AppError('NOT_FOUND', 'Template not found', 404);
    const versions = await this.db
      .select()
      .from(tenantOnboardingTemplateVersions)
      .where(eq(tenantOnboardingTemplateVersions.templateId, id))
      .orderBy(desc(tenantOnboardingTemplateVersions.versionNumber));
    return { ...def, versions };
  }

  // ── Invitations ───────────────────────────────────────────

  async createInvitation(tenantId: string, dto: CreateInvitationDto) {
    await this.requireTenantAccess(tenantId, true);
    const { userId } = RequestContext.requirePrincipal();
    const { token, tokenHash } = generateInvitationToken();
    const [row] = await this.db
      .insert(tenantInvitations)
      .values({
        tenantId,
        email: dto.email.toLowerCase(),
        roleCode: dto.roleCode ?? 'OPERATIONS_USER',
        tokenHash,
        expiresAt: invitationExpiresAt(72),
        invitedBy: userId,
        status: 'PENDING',
      })
      .returning();
    await this.audit.write({
      action: 'USER_INVITED',
      resourceType: 'TENANT_INVITATION',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { email: dto.email.toLowerCase().replace(/(^.).*(@.*)/, '$1***$2') },
    });
    // Return raw token once — never stored
    return { invitation: { ...row!, tokenHash: undefined }, token };
  }

  async listInvitations(tenantId: string) {
    await this.requireTenantAccess(tenantId);
    const items = await this.db
      .select({
        id: tenantInvitations.id,
        email: tenantInvitations.email,
        roleCode: tenantInvitations.roleCode,
        status: tenantInvitations.status,
        expiresAt: tenantInvitations.expiresAt,
        createdAt: tenantInvitations.createdAt,
      })
      .from(tenantInvitations)
      .where(eq(tenantInvitations.tenantId, tenantId))
      .orderBy(desc(tenantInvitations.createdAt));
    return { items };
  }

  /** Public — no principal. Never returns tokenHash or tenantId. */
  async previewInvitation(token: string) {
    const invitation = await this.loadInvitationByToken(token);
    this.assertInvitationPending(invitation);

    const [tenant] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, invitation.tenantId))
      .limit(1);
    if (!tenant) throw new AppError('NOT_FOUND', 'Tenant not found', 404);

    return {
      email: invitation.email,
      tenantCode: tenant.code,
      tenantName: tenant.displayName ?? tenant.name,
      roleCode: invitation.roleCode,
      expiresAt: invitation.expiresAt,
    };
  }

  /** Public — no principal. Creates the invited user and marks the invitation ACCEPTED atomically. */
  async acceptInvitation(dto: AcceptInvitationDto) {
    const invitation = await this.loadInvitationByToken(dto.token);
    this.assertInvitationPending(invitation);

    const [tenant] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, invitation.tenantId))
      .limit(1);
    if (!tenant) throw new AppError('NOT_FOUND', 'Tenant not found', 404);
    if (!canTenantLogin(tenant.status)) {
      throw new AppError('TENANT_NOT_ACTIVE', 'Tenant is not accepting new users', 403);
    }

    const [existingUser] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, invitation.email)))
      .limit(1);
    if (existingUser) {
      throw new AppError('USER_ALREADY_EXISTS', 'A user with this email already exists', 409);
    }

    const [role] = await this.db
      .select()
      .from(roles)
      .where(and(eq(roles.tenantId, tenant.id), eq(roles.code, invitation.roleCode)))
      .limit(1);
    if (!role) {
      throw new AppError('ROLE_NOT_FOUND', 'Invitation role no longer exists', 409);
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const createdUser = await this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          tenantId: tenant.id,
          email: invitation.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          status: 'ACTIVE',
        })
        .returning();

      await tx.insert(userRoles).values({
        tenantId: tenant.id,
        userId: user!.id,
        roleId: role.id,
      });

      // Optimistic: only succeeds if still PENDING — protects against a concurrent accept.
      const [accepted] = await tx
        .update(tenantInvitations)
        .set({
          status: 'ACCEPTED',
          acceptedAt: new Date(),
          acceptedUserId: user!.id,
          updatedAt: new Date(),
        })
        .where(and(eq(tenantInvitations.id, invitation.id), eq(tenantInvitations.status, 'PENDING')))
        .returning({ id: tenantInvitations.id });
      if (!accepted) {
        throw new AppError('INVITATION_ALREADY_ACCEPTED', 'Invitation already accepted', 409);
      }

      return user!;
    });

    await this.audit.write({
      action: 'USER_INVITATION_ACCEPTED',
      resourceType: 'TENANT_INVITATION',
      resourceId: invitation.id,
      result: 'SUCCESS',
      tenantId: tenant.id,
      actorUserId: createdUser.id,
      metadata: { email: invitation.email.replace(/(^.).*(@.*)/, '$1***$2') },
    });

    return { tenantCode: tenant.code, email: invitation.email };
  }

  // ── Configuration packages ────────────────────────────────

  async exportConfiguration(tenantId: string) {
    await this.requireTenantAccess(tenantId);
    const { userId } = RequestContext.requirePrincipal();
    const [tenant] = await this.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    const [exp] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenantId))
      .limit(1);

    const lobs = await this.db
      .select({ code: insuranceLobs.code, name: insuranceLobs.nameKey })
      .from(insuranceLobs)
      .where(eq(insuranceLobs.tenantId, tenantId));
    const products = await this.db
      .select({
        code: insuranceProducts.code,
        name: insuranceProducts.nameKey,
        lobCode: insuranceLobs.code,
      })
      .from(insuranceProducts)
      .innerJoin(insuranceLobs, eq(insuranceLobs.id, insuranceProducts.lobId))
      .where(eq(insuranceProducts.tenantId, tenantId));

    const workflowDefs = await this.db
      .select()
      .from(workflowDefinitions)
      .where(eq(workflowDefinitions.tenantId, tenantId));
    const workflows: NonNullable<ConfigurationPackagePayload['workflows']> = [];
    for (const def of workflowDefs) {
      const [publishedVersion] = await this.db
        .select({ graph: workflowVersions.graph, checksum: workflowVersions.checksum })
        .from(workflowVersions)
        .where(
          and(eq(workflowVersions.definitionId, def.id), eq(workflowVersions.status, 'PUBLISHED')),
        )
        .orderBy(desc(workflowVersions.versionNumber))
        .limit(1);
      workflows.push({
        code: def.code,
        name: def.name,
        resourceType: def.resourceType,
        description: def.description ?? undefined,
        publishedGraph: publishedVersion?.graph,
        checksum: publishedVersion?.checksum ?? undefined,
      });
    }

    const docTypeRows = await this.db
      .select({
        code: documentTypes.code,
        name: documentTypes.name,
        description: documentTypes.description,
        sourceTypes: documentTypes.sourceTypes,
      })
      .from(documentTypes)
      .where(eq(documentTypes.tenantId, tenantId));
    const docTypesPayload: NonNullable<ConfigurationPackagePayload['documentTypes']> =
      docTypeRows.map((d) => ({
        code: d.code,
        name: d.name,
        description: d.description ?? undefined,
        sourceTypes: d.sourceTypes ?? [],
      }));

    const docTemplateRows = await this.db
      .select()
      .from(documentTemplates)
      .where(eq(documentTemplates.tenantId, tenantId));
    const docTemplatesPayload: NonNullable<ConfigurationPackagePayload['documentTemplates']> = [];
    for (const tmpl of docTemplateRows) {
      const [publishedVersion] = await this.db
        .select()
        .from(documentTemplateVersions)
        .where(
          and(
            eq(documentTemplateVersions.templateId, tmpl.id),
            eq(documentTemplateVersions.status, 'PUBLISHED'),
          ),
        )
        .orderBy(desc(documentTemplateVersions.versionNumber))
        .limit(1);
      docTemplatesPayload.push({
        code: tmpl.code,
        name: tmpl.name,
        documentTypeCode: tmpl.documentTypeCode,
        publishedVersion: publishedVersion
          ? {
              bodyHtml: publishedVersion.bodyHtml,
              headerHtml: publishedVersion.headerHtml ?? undefined,
              footerHtml: publishedVersion.footerHtml ?? undefined,
              css: publishedVersion.css,
              locale: publishedVersion.locale,
            }
          : undefined,
      });
    }

    const notifDefs = await this.db
      .select()
      .from(notificationDefinitions)
      .where(eq(notificationDefinitions.tenantId, tenantId));
    const notifsPayload: NonNullable<ConfigurationPackagePayload['notificationDefinitions']> = [];
    for (const def of notifDefs) {
      const [publishedVersion] = await this.db
        .select({ config: notificationDefinitionVersions.config })
        .from(notificationDefinitionVersions)
        .where(
          and(
            eq(notificationDefinitionVersions.definitionId, def.id),
            eq(notificationDefinitionVersions.status, 'PUBLISHED'),
          ),
        )
        .orderBy(desc(notificationDefinitionVersions.versionNumber))
        .limit(1);
      const config = (publishedVersion?.config ?? undefined) as Record<string, unknown> | undefined;
      const channels = Array.isArray(config?.channels) ? (config!.channels as string[]) : undefined;
      notifsPayload.push({
        code: def.code,
        eventCode: def.eventCode,
        name: def.name,
        channels,
        config,
      });
    }

    const payload: ConfigurationPackagePayload = {
      ...buildEmptyConfigurationPackage(tenant?.code),
      experience: exp
        ? {
            defaultLocale: exp.defaultLocale,
            timezone: exp.timezone,
            currency: exp.currency as Record<string, unknown>,
            theme: exp.theme as Record<string, unknown>,
          }
        : undefined,
      lobs,
      products,
      workflows,
      documentTypes: docTypesPayload,
      documentTemplates: docTemplatesPayload,
      notificationDefinitions: notifsPayload,
    };

    const checksum = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const [pkg] = await this.db
      .insert(tenantConfigurationPackages)
      .values({
        tenantId,
        code: `export-${Date.now()}`,
        name: `Export ${tenant?.code}`,
        payload,
        checksum,
        createdBy: userId,
      })
      .returning();

    await this.audit.write({
      action: 'CONFIGURATION_EXPORTED',
      resourceType: 'TENANT_CONFIGURATION_PACKAGE',
      resourceId: pkg!.id,
      result: 'SUCCESS',
    });
    return { package: payload, packageId: pkg!.id, checksum };
  }

  async validateImport(tenantId: string, dto: ImportPackageDto) {
    await this.requireTenantAccess(tenantId);
    return validateConfigurationPackage(dto.package);
  }

  async importConfiguration(tenantId: string, dto: ImportPackageDto) {
    await this.requireTenantAccess(tenantId, true);
    const { userId } = RequestContext.requirePrincipal();

    // Reject packages carrying forbidden fields (any depth) before touching the DB.
    const safety = assertConfigurationPackageSafe(dto.package);
    if (!safety.safe) {
      throw new AppError('PACKAGE_FORBIDDEN_FIELDS', 'Configuration package rejected', 400, {
        errors: safety.errors,
      });
    }
    const validation = validateConfigurationPackage(dto.package);
    if (!validation.valid) {
      throw new AppError('PACKAGE_INVALID', 'Configuration package rejected', 400, {
        errors: validation.errors,
      });
    }
    if (dto.dryRun) return { dryRun: true, valid: true, imported: false };

    const pkg = validation.package!;

    // Entire import is one transaction — any failure rolls back the whole package (no partial config).
    await this.db.transaction(async (tx) => {
      if (pkg.experience) {
        const [exp] = await tx
          .select()
          .from(tenantExperience)
          .where(eq(tenantExperience.tenantId, tenantId))
          .limit(1);
        if (exp) {
          await tx
            .update(tenantExperience)
            .set({
              defaultLocale: pkg.experience.defaultLocale ?? exp.defaultLocale,
              timezone: pkg.experience.timezone ?? exp.timezone,
              currency: (pkg.experience.currency ?? exp.currency) as Record<string, unknown>,
              theme: (pkg.experience.theme ?? exp.theme) as Record<string, unknown>,
              updatedAt: new Date(),
            })
            .where(eq(tenantExperience.id, exp.id));
        } else {
          await tx.insert(tenantExperience).values({
            tenantId,
            defaultLocale: pkg.experience.defaultLocale ?? 'en-US',
            timezone: pkg.experience.timezone ?? 'UTC',
            currency: (pkg.experience.currency ?? DEFAULT_CURRENCY_USD) as Record<string, unknown>,
            theme: (pkg.experience.theme ?? DEFAULT_THEME) as unknown as Record<string, unknown>,
          });
        }
      }

      // LOBs — create missing codes only (no transactional data).
      for (const lob of pkg.lobs ?? []) {
        const [exists] = await tx
          .select()
          .from(insuranceLobs)
          .where(and(eq(insuranceLobs.tenantId, tenantId), eq(insuranceLobs.code, lob.code)))
          .limit(1);
        if (!exists) {
          await tx.insert(insuranceLobs).values({
            tenantId,
            code: lob.code,
            nameKey: lob.name,
            descriptionKey: '',
            status: 'ACTIVE',
          });
        }
      }

      // Workflows — definition + PUBLISHED version graph, skip if code already exists.
      for (const wf of pkg.workflows ?? []) {
        const [exists] = await tx
          .select({ id: workflowDefinitions.id })
          .from(workflowDefinitions)
          .where(and(eq(workflowDefinitions.tenantId, tenantId), eq(workflowDefinitions.code, wf.code)))
          .limit(1);
        if (exists) continue;

        const hasGraph = !!wf.publishedGraph;
        const [definition] = await tx
          .insert(workflowDefinitions)
          .values({
            tenantId,
            code: wf.code,
            name: wf.name,
            description: wf.description ?? null,
            resourceType: wf.resourceType ?? 'GENERIC',
            status: hasGraph ? 'PUBLISHED' : 'DRAFT',
            currentVersionNumber: hasGraph ? 1 : 0,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();
        if (hasGraph) {
          await tx.insert(workflowVersions).values({
            tenantId,
            definitionId: definition!.id,
            versionNumber: 1,
            status: 'PUBLISHED',
            graph: wf.publishedGraph as Record<string, unknown>,
            checksum: wf.checksum ?? null,
            publishedAt: new Date(),
            publishedBy: userId,
            createdBy: userId,
          });
        }
      }

      // Document types — create missing codes only.
      for (const dt of pkg.documentTypes ?? []) {
        const [exists] = await tx
          .select({ id: documentTypes.id })
          .from(documentTypes)
          .where(and(eq(documentTypes.tenantId, tenantId), eq(documentTypes.code, dt.code)))
          .limit(1);
        if (!exists) {
          await tx.insert(documentTypes).values({
            tenantId,
            code: dt.code,
            name: dt.name,
            description: dt.description ?? null,
            sourceTypes: dt.sourceTypes ?? [],
            status: 'ACTIVE',
          });
        }
      }

      // Document templates — template + PUBLISHED version body, skip if code already exists.
      for (const dtmpl of pkg.documentTemplates ?? []) {
        const [exists] = await tx
          .select({ id: documentTemplates.id })
          .from(documentTemplates)
          .where(
            and(eq(documentTemplates.tenantId, tenantId), eq(documentTemplates.code, dtmpl.code)),
          )
          .limit(1);
        if (exists) continue;

        const hasVersion = !!dtmpl.publishedVersion;
        const [template] = await tx
          .insert(documentTemplates)
          .values({
            tenantId,
            code: dtmpl.code,
            name: dtmpl.name,
            documentTypeCode: dtmpl.documentTypeCode ?? 'GENERIC',
            status: hasVersion ? 'PUBLISHED' : 'DRAFT',
            currentVersionNumber: hasVersion ? 1 : 0,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();
        if (hasVersion) {
          const v = dtmpl.publishedVersion!;
          await tx.insert(documentTemplateVersions).values({
            tenantId,
            templateId: template!.id,
            versionNumber: 1,
            status: 'PUBLISHED',
            locale: v.locale ?? 'en-US',
            bodyHtml: v.bodyHtml,
            headerHtml: v.headerHtml ?? null,
            footerHtml: v.footerHtml ?? null,
            css: v.css ?? '',
            publishedAt: new Date(),
            publishedBy: userId,
            createdBy: userId,
          });
        }
      }

      // Notification definitions — stub definition + PUBLISHED version config, skip if code already exists.
      // Note: the export payload does not carry per-channel template copy (subject/body), so
      // notificationTemplates rows are intentionally not recreated here.
      for (const notif of pkg.notificationDefinitions ?? []) {
        const [exists] = await tx
          .select({ id: notificationDefinitions.id })
          .from(notificationDefinitions)
          .where(
            and(
              eq(notificationDefinitions.tenantId, tenantId),
              eq(notificationDefinitions.code, notif.code),
            ),
          )
          .limit(1);
        if (exists) continue;

        const hasConfig = !!notif.config;
        const [definition] = await tx
          .insert(notificationDefinitions)
          .values({
            tenantId,
            code: notif.code,
            name: notif.name,
            eventCode: notif.eventCode,
            status: hasConfig ? 'PUBLISHED' : 'DRAFT',
            currentVersionNumber: hasConfig ? 1 : 0,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();
        if (hasConfig) {
          const config = { channels: notif.channels ?? [], ...notif.config };
          await tx.insert(notificationDefinitionVersions).values({
            tenantId,
            definitionId: definition!.id,
            versionNumber: 1,
            status: 'PUBLISHED',
            config,
            checksum: createHash('sha256').update(JSON.stringify(config)).digest('hex'),
            publishedAt: new Date(),
            publishedBy: userId,
            createdBy: userId,
          });
        }
      }
    });

    await this.audit.write({
      action: 'CONFIGURATION_IMPORTED',
      resourceType: 'TENANT',
      resourceId: tenantId,
      result: 'SUCCESS',
      metadata: { sourceTenantCode: pkg.sourceTenantCode },
      actorUserId: userId,
    });
    return { imported: true, valid: true };
  }

  async cloneConfiguration(tenantId: string, dto: CloneConfigDto) {
    this.requirePlatformAdmin();
    await this.requireTenantAccess(tenantId, true);
    if (dto.sourceTenantId === tenantId) {
      throw new AppError('CLONE_SAME_TENANT', 'Cannot clone from self', 400);
    }
    // Platform admin can read any tenant's configuration for cloning purposes.
    const exported = await this.exportConfiguration(dto.sourceTenantId);
    const payload: ConfigurationPackagePayload = {
      ...exported.package,
      sourceTenantCode: exported.package.sourceTenantCode,
    };
    delete (payload as { users?: unknown }).users;

    // Safety: never allow transactional entities through
    const safety = assertConfigurationPackageSafe(payload);
    if (!safety.safe) {
      throw new AppError('PACKAGE_FORBIDDEN_FIELDS', 'Clone source package rejected', 400, {
        errors: safety.errors,
      });
    }

    const imported = await this.importConfiguration(tenantId, {
      package: payload as never,
      dryRun: false,
    });

    // Materialize tenant-owned products / fields / forms / finance / notification templates /
    // quote+policy sequences using existing seed helpers (orchestration — not a second engine).
    // Full product configuration graphs are not binary-copied; each tenant gets independent
    // published configuration items derived from the platform catalog (same as Tenant A bootstrap).
    const principal = RequestContext.requirePrincipal();
    const [admin] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.status, 'ACTIVE')))
      .limit(1);
    const actorUserId = admin?.id ?? principal.userId;

    const {
      seedPlatformInsuranceCatalog,
      seedTenantInsurance,
    } = await import('../seed/insurance-seed');
    const { seedTenantFinance } = await import('../seed/finance-seed');
    const { seedTenantQuotes } = await import('../seed/quote-seed');
    const { seedTenantNotifications } = await import('../seed/notification-seed');

    const platformCatalog = await seedPlatformInsuranceCatalog(this.db);
    await seedTenantInsurance(
      this.db,
      {
        tenantId,
        userId: actorUserId,
        currencies: ['USD', 'INR', 'VND', 'CNY'],
        locales: ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'],
        includeDrone: true,
      },
      platformCatalog,
    );
    await seedTenantFinance(this.db, {
      tenantId,
      userId: actorUserId,
      currencyCode:
        ((payload.experience?.currency as { code?: string } | undefined)?.code as string) ?? 'USD',
    });
    await seedTenantQuotes(this.db, {
      tenantId,
      userId: actorUserId,
      includeMotorAgeRule: true,
    });
    // Ensure full notification template copy (definitions alone are not enough for send)
    await seedTenantNotifications(this.db, tenantId, actorUserId);

    await this.audit.write({
      action: 'CONFIGURATION_CLONED',
      resourceType: 'TENANT',
      resourceId: tenantId,
      result: 'SUCCESS',
      metadata: {
        sourceTenantId: dto.sourceTenantId,
        sourceTenantCode: payload.sourceTenantCode,
      },
    });

    return { ...imported, cloned: true, materialized: ['products', 'finance', 'notifications', 'sequences'] };
  }

  async cloneOnboardingTemplate(templateId: string, dto: CloneOnboardingTemplateDto) {
    const principal = RequestContext.requirePrincipal();
    const [source] = await this.db
      .select()
      .from(tenantOnboardingTemplates)
      .where(eq(tenantOnboardingTemplates.id, templateId))
      .limit(1);
    if (!source) throw new AppError('NOT_FOUND', 'Template not found', 404);

    const [publishedVersion] = await this.db
      .select()
      .from(tenantOnboardingTemplateVersions)
      .where(
        and(
          eq(tenantOnboardingTemplateVersions.templateId, source.id),
          eq(tenantOnboardingTemplateVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(tenantOnboardingTemplateVersions.versionNumber))
      .limit(1);
    if (!publishedVersion) {
      throw new AppError('TEMPLATE_NOT_PUBLISHED', 'Source template has no published version', 409);
    }

    const targetTenantId = principal.tenantId;
    const newCode = dto.code ?? `${source.code}-CLONE`;
    const [codeTaken] = await this.db
      .select({ id: tenantOnboardingTemplates.id })
      .from(tenantOnboardingTemplates)
      .where(
        and(
          eq(tenantOnboardingTemplates.tenantId, targetTenantId),
          eq(tenantOnboardingTemplates.code, newCode),
        ),
      )
      .limit(1);
    if (codeTaken) {
      throw new AppError('TEMPLATE_CODE_TAKEN', 'A template with this code already exists', 409);
    }

    const clone = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(tenantOnboardingTemplates)
        .values({
          tenantId: targetTenantId,
          code: newCode,
          name: dto.name ?? `${source.name} (Clone)`,
          description: source.description,
          status: 'DRAFT',
          isSystem: false,
          currentVersionNumber: 1,
          createdBy: principal.userId,
          updatedBy: principal.userId,
        })
        .returning();
      await tx.insert(tenantOnboardingTemplateVersions).values({
        templateId: created!.id,
        versionNumber: 1,
        status: 'DRAFT',
        graph: publishedVersion.graph,
        checksum: publishedVersion.checksum,
        createdBy: principal.userId,
      });
      return created!;
    });

    await this.audit.write({
      action: 'TEMPLATE_CLONED',
      resourceType: 'TENANT_ONBOARDING_TEMPLATE',
      resourceId: clone.id,
      result: 'SUCCESS',
      metadata: { sourceTemplateId: source.id, code: newCode },
    });

    // Platform/source template is never mutated by this operation.
    return this.getTemplate(clone.id);
  }

  // ── helpers ───────────────────────────────────────────────

  private async loadInvitationByToken(token: string) {
    const tokenHash = hashInvitationToken(token);
    const [invitation] = await this.db
      .select()
      .from(tenantInvitations)
      .where(eq(tenantInvitations.tokenHash, tokenHash))
      .limit(1);
    if (!invitation) {
      throw new AppError('INVITATION_NOT_FOUND', 'Invitation not found', 404);
    }
    if (invitation.status === 'PENDING' && invitation.expiresAt.getTime() < Date.now()) {
      await this.db
        .update(tenantInvitations)
        .set({ status: 'EXPIRED', updatedAt: new Date() })
        .where(and(eq(tenantInvitations.id, invitation.id), eq(tenantInvitations.status, 'PENDING')));
      invitation.status = 'EXPIRED';
    }
    return invitation;
  }

  private assertInvitationPending(invitation: { status: string }): void {
    if (invitation.status === 'ACCEPTED') {
      throw new AppError('INVITATION_ALREADY_ACCEPTED', 'Invitation already accepted', 409);
    }
    if (invitation.status === 'EXPIRED') {
      throw new AppError('INVITATION_EXPIRED', 'Invitation has expired', 410);
    }
    if (invitation.status === 'REVOKED') {
      throw new AppError('INVITATION_REVOKED', 'Invitation has been revoked', 410);
    }
    if (invitation.status !== 'PENDING') {
      throw new AppError('INVITATION_INVALID', 'Invitation is not valid', 409);
    }
  }

  private async recomputeOnboardingProgress(tenantId: string, userId: string) {
    const data = await this.getOnboarding(tenantId);
    if (!data.onboarding) return data;
    const progress = computeProgressPercent(
      data.steps.map((s) => ({ required: s.required, status: s.status })),
    );
    const next = data.steps.find(
      (s) => s.status === 'NOT_STARTED' || s.status === 'IN_PROGRESS' || s.status === 'BLOCKED',
    );
    const allRequiredDone = data.steps
      .filter((s) => s.required)
      .every((s) => s.status === 'COMPLETED' || s.status === 'SKIPPED');
    await this.db
      .update(tenantOnboardings)
      .set({
        progressPercent: progress,
        currentStepCode: next?.stepCode ?? data.onboarding.currentStepCode,
        status: allRequiredDone ? 'READY' : 'IN_PROGRESS',
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(tenantOnboardings.id, data.onboarding.id));
    return this.getOnboarding(tenantId);
  }

  private async resolvePublishedTemplate(code: string) {
    const [definition] = await this.db
      .select()
      .from(tenantOnboardingTemplates)
      .where(
        and(
          eq(tenantOnboardingTemplates.code, code),
          eq(tenantOnboardingTemplates.status, 'PUBLISHED'),
        ),
      )
      .limit(1);
    if (!definition) {
      // Fall back to in-memory standard graph for bootstrap
      return {
        definition: { id: null as unknown as string, code },
        version: {
          id: null as unknown as string,
          graph: STANDARD_INSURANCE_TENANT_GRAPH as unknown as Record<string, unknown>,
        },
      };
    }
    const [version] = await this.db
      .select()
      .from(tenantOnboardingTemplateVersions)
      .where(
        and(
          eq(tenantOnboardingTemplateVersions.templateId, definition.id),
          eq(tenantOnboardingTemplateVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(tenantOnboardingTemplateVersions.versionNumber))
      .limit(1);
    if (!version) throw new AppError('TEMPLATE_NOT_PUBLISHED', 'No published template version', 404);
    return { definition, version };
  }

  private async isPlatformAdminAsync(principal: {
    tenantId: string;
    permissions: string[];
  }): Promise<boolean> {
    if (principal.permissions.includes('TENANT:CREATE')) return true;
    const [t] = await this.db
      .select({ code: tenants.code })
      .from(tenants)
      .where(eq(tenants.id, principal.tenantId))
      .limit(1);
    return t?.code === 'platform';
  }

  private isPlatformAdmin(principal: { permissions: string[] }): boolean {
    // Sync path for permission-only checks; TENANT:CREATE is platform-gated via seed.
    return principal.permissions.includes('TENANT:CREATE');
  }

  private requirePlatformAdmin() {
    const principal = RequestContext.requirePrincipal();
    if (!this.isPlatformAdmin(principal)) {
      throw new AppError('FORBIDDEN', 'Platform administration required', 403);
    }
  }

  private async requireTenantAccess(tenantId: string, write = false) {
    const principal = RequestContext.requirePrincipal();
    const [tenant] = await this.db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) throw new AppError('NOT_FOUND', 'Tenant not found', 404);

    const isPlatform = await this.isPlatformAdminAsync(principal);
    if (!isPlatform && principal.tenantId !== tenantId) {
      throw new AppError('NOT_FOUND', 'Tenant not found', 404);
    }
    if (write) {
      const allowed =
        principal.permissions.includes('TENANT:EDIT') ||
        principal.permissions.includes('ONBOARDING:EDIT') ||
        principal.permissions.includes('TENANT:CREATE') ||
        principal.permissions.includes('TENANT:ACTIVATE') ||
        principal.permissions.includes('TENANT:SUSPEND');
      if (!allowed) {
        throw new AppError('FORBIDDEN', 'Insufficient permissions', 403);
      }
    }
    return tenant;
  }
}
