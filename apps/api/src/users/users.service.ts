import { Inject, Injectable } from '@nestjs/common';
import {
  roles,
  userRoles,
  users,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import * as bcrypt from 'bcryptjs';
import { and, eq, inArray } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type { CreateUserDto, UpdateUserDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const { tenantId } = RequestContext.requirePrincipal();
    const rows = await this.db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.tenantId, tenantId));
    return { items: rows };
  }

  async getById(userId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const user = await this.findTenantUser(tenantId, userId);
    const assignedRoles = await this.db
      .select({
        id: roles.id,
        code: roles.code,
        name: roles.name,
      })
      .from(userRoles)
      .innerJoin(roles, and(eq(roles.id, userRoles.roleId), eq(roles.tenantId, tenantId)))
      .where(and(eq(userRoles.userId, userId), eq(userRoles.tenantId, tenantId)));

    return { ...user, roles: assignedRoles };
  }

  async create(dto: CreateUserDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const email = dto.email.toLowerCase();
    const existing = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
      .limit(1);
    if (existing[0]) {
      throw new AppError('CONFLICT', 'User email already exists in this tenant', 409);
    }

    if (dto.roleIds?.length) {
      await this.assertRolesInTenant(tenantId, dto.roleIds);
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const [created] = await this.db
      .insert(users)
      .values({
        tenantId,
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        status: dto.status ?? 'ACTIVE',
      })
      .returning({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        createdAt: users.createdAt,
      });

    if (!created) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create user', 500);
    }

    if (dto.roleIds?.length) {
      await this.db.insert(userRoles).values(
        dto.roleIds.map((roleId) => ({
          tenantId,
          userId: created.id,
          roleId,
        })),
      );
      await this.audit.write({
        action: 'ROLE_ASSIGNED',
        resourceType: 'USER',
        resourceId: created.id,
        result: 'SUCCESS',
        metadata: { roleIds: dto.roleIds },
      });
    }

    await this.audit.write({
      action: 'USER_CREATED',
      resourceType: 'USER',
      resourceId: created.id,
      result: 'SUCCESS',
    });

    return created;
  }

  async update(userId: string, dto: UpdateUserDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findTenantUser(tenantId, userId);

    if (dto.email) {
      const email = dto.email.toLowerCase();
      const clash = await this.db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
        .limit(1);
      if (clash[0] && clash[0].id !== userId) {
        throw new AppError('CONFLICT', 'User email already exists in this tenant', 409);
      }
    }

    if (dto.roleIds) {
      await this.assertRolesInTenant(tenantId, dto.roleIds);
    }

    const patch: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (dto.firstName !== undefined) patch.firstName = dto.firstName;
    if (dto.lastName !== undefined) patch.lastName = dto.lastName;
    if (dto.email !== undefined) patch.email = dto.email.toLowerCase();
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.password !== undefined) patch.passwordHash = await bcrypt.hash(dto.password, 12);

    const [updated] = await this.db
      .update(users)
      .set(patch)
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .returning({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        updatedAt: users.updatedAt,
      });

    if (dto.roleIds) {
      await this.db
        .delete(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.tenantId, tenantId)));
      if (dto.roleIds.length) {
        await this.db.insert(userRoles).values(
          dto.roleIds.map((roleId) => ({ tenantId, userId, roleId })),
        );
      }
      await this.audit.write({
        action: 'PERMISSION_CHANGED',
        resourceType: 'USER',
        resourceId: userId,
        result: 'SUCCESS',
        metadata: { roleIds: dto.roleIds },
      });
    }

    await this.audit.write({
      action: 'USER_UPDATED',
      resourceType: 'USER',
      resourceId: userId,
      result: 'SUCCESS',
    });

    return updated;
  }

  async suspend(userId: string) {
    return this.setStatus(userId, 'SUSPENDED', 'USER_SUSPENDED');
  }

  async activate(userId: string) {
    return this.setStatus(userId, 'ACTIVE', 'USER_ACTIVATED');
  }

  private async setStatus(
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED',
    action: string,
  ) {
    const { tenantId, userId: actorId } = RequestContext.requirePrincipal();
    if (userId === actorId && status === 'SUSPENDED') {
      throw new AppError('INVALID_OPERATION', 'You cannot suspend your own account', 400);
    }
    await this.findTenantUser(tenantId, userId);
    const [updated] = await this.db
      .update(users)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .returning({
        id: users.id,
        status: users.status,
      });
    await this.audit.write({
      action,
      resourceType: 'USER',
      resourceId: userId,
      result: 'SUCCESS',
    });
    return updated;
  }

  private async findTenantUser(tenantId: string, userId: string) {
    const [user] = await this.db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .limit(1);

    if (!user) {
      // Do not reveal cross-tenant existence
      throw new AppError('NOT_FOUND', 'User not found', 404);
    }
    return user;
  }

  private async assertRolesInTenant(tenantId: string, roleIds: string[]) {
    if (!roleIds.length) return;
    const found = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.tenantId, tenantId), inArray(roles.id, roleIds)));
    if (found.length !== roleIds.length) {
      throw new AppError('INVALID_ROLE', 'One or more roles are invalid for this tenant', 400);
    }
  }
}
