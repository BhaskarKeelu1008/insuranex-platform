import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { permissionCode } from '@insuranex/authorization';
import {
  permissions,
  rolePermissions,
  revokedTokens,
  roles,
  tenants,
  userRoles,
  users,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import * as bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { AuditService } from '../audit/audit.service';
import { DATABASE } from '../database/database.tokens';
import { RequestContext } from '../common/request-context';
import type { LoginDto } from './auth.dto';
import type { AccessTokenPayload } from './auth.guard';

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto) {
    this.assertNotRateLimited(`${dto.tenantCode}:${dto.email}`.toLowerCase());

    const [tenant] = await this.db
      .select()
      .from(tenants)
      .where(eq(tenants.code, dto.tenantCode))
      .limit(1);

    if (!tenant || tenant.status !== 'ACTIVE') {
      await this.audit.write({
        action: 'LOGIN_FAILURE',
        resourceType: 'AUTH',
        result: 'FAILURE',
        tenantId: tenant?.id ?? null,
        metadata: { reason: 'tenant_unavailable', tenantCode: dto.tenantCode },
      });
      throw new AppError('INVALID_CREDENTIALS', 'Invalid credentials', 401);
    }

    const [user] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, dto.email.toLowerCase())))
      .limit(1);

    if (!user) {
      this.recordFailedAttempt(`${dto.tenantCode}:${dto.email}`.toLowerCase());
      await this.audit.write({
        action: 'LOGIN_FAILURE',
        resourceType: 'AUTH',
        result: 'FAILURE',
        tenantId: tenant.id,
        metadata: { reason: 'unknown_user' },
      });
      throw new AppError('INVALID_CREDENTIALS', 'Invalid credentials', 401);
    }

    if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
      await this.audit.write({
        action: 'LOGIN_FAILURE',
        resourceType: 'AUTH',
        result: 'FAILURE',
        tenantId: tenant.id,
        actorUserId: user.id,
        metadata: { reason: 'user_not_active', status: user.status },
      });
      throw new AppError('INVALID_CREDENTIALS', 'Invalid credentials', 401);
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      this.recordFailedAttempt(`${dto.tenantCode}:${dto.email}`.toLowerCase());
      await this.audit.write({
        action: 'LOGIN_FAILURE',
        resourceType: 'AUTH',
        result: 'FAILURE',
        tenantId: tenant.id,
        actorUserId: user.id,
        metadata: { reason: 'bad_password' },
      });
      throw new AppError('INVALID_CREDENTIALS', 'Invalid credentials', 401);
    }

    const jti = randomUUID();
    const payload: AccessTokenPayload = {
      sub: user.id,
      tenantId: user.tenantId,
      email: user.email,
      jti,
    };

    const accessToken = await this.jwt.signAsync(payload);
    await this.db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId)));

    loginAttempts.delete(`${dto.tenantCode}:${dto.email}`.toLowerCase());

    await this.audit.write({
      action: 'LOGIN_SUCCESS',
      resourceType: 'AUTH',
      resourceId: user.id,
      result: 'SUCCESS',
      tenantId: tenant.id,
      actorUserId: user.id,
    });

    const profile = await this.buildProfile(user.tenantId, user.id);
    return { accessToken, tokenType: 'Bearer' as const, expiresIn: this.getExpiresInSeconds(), user: profile };
  }

  async me() {
    const principal = RequestContext.requirePrincipal();
    return this.buildProfile(principal.tenantId, principal.userId);
  }

  async logout() {
    const principal = RequestContext.requirePrincipal();
    const expiresAt = new Date(Date.now() + this.getExpiresInSeconds() * 1000);
    await this.db.insert(revokedTokens).values({
      jti: principal.jti,
      tenantId: principal.tenantId,
      userId: principal.userId,
      expiresAt,
    });
    await this.audit.write({
      action: 'LOGOUT',
      resourceType: 'AUTH',
      resourceId: principal.userId,
      result: 'SUCCESS',
      tenantId: principal.tenantId,
      actorUserId: principal.userId,
    });
    return { ok: true };
  }

  private async buildProfile(tenantId: string, userId: string) {
    const [user] = await this.db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        preferredLocale: users.preferredLocale,
        preferredTimezone: users.preferredTimezone,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .limit(1);

    if (!user) {
      throw new AppError('NOT_FOUND', 'User not found', 404);
    }

    const [tenant] = await this.db
      .select({ id: tenants.id, code: tenants.code, name: tenants.name, status: tenants.status })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    const assigned = await this.db
      .select({
        roleCode: roles.code,
        resource: permissions.resource,
        action: permissions.action,
      })
      .from(userRoles)
      .innerJoin(roles, and(eq(roles.id, userRoles.roleId), eq(roles.tenantId, tenantId)))
      .innerJoin(
        rolePermissions,
        and(eq(rolePermissions.roleId, roles.id), eq(rolePermissions.tenantId, tenantId)),
      )
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(and(eq(userRoles.userId, userId), eq(userRoles.tenantId, tenantId)));

    return {
      ...user,
      tenant,
      roles: [...new Set(assigned.map((r) => r.roleCode))],
      permissions: [...new Set(assigned.map((r) => permissionCode(r.resource, r.action)))],
    };
  }

  private getExpiresInSeconds(): number {
    const raw = process.env.JWT_EXPIRES_IN ?? '8h';
    if (raw.endsWith('h')) {
      return Number(raw.slice(0, -1)) * 3600;
    }
    if (raw.endsWith('m')) {
      return Number(raw.slice(0, -1)) * 60;
    }
    return Number(raw) || 28800;
  }

  private assertNotRateLimited(key: string): void {
    const entry = loginAttempts.get(key);
    if (!entry) {
      return;
    }
    if (Date.now() > entry.resetAt) {
      loginAttempts.delete(key);
      return;
    }
    if (entry.count >= 10) {
      throw new AppError('TOO_MANY_ATTEMPTS', 'Too many login attempts. Try again later.', 429);
    }
  }

  private recordFailedAttempt(key: string): void {
    const now = Date.now();
    const entry = loginAttempts.get(key);
    if (!entry || now > entry.resetAt) {
      loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
      return;
    }
    entry.count += 1;
  }
}
