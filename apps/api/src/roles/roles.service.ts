import { Inject, Injectable } from '@nestjs/common';
import {
  permissions,
  rolePermissions,
  roles,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, eq, inArray } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type { CreateRoleDto, SetRolePermissionsDto, UpdateRoleDto } from './roles.dto';

@Injectable()
export class RolesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db.select().from(roles).where(eq(roles.tenantId, tenantId));
    return { items };
  }

  async getById(roleId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const role = await this.findTenantRole(tenantId, roleId);
    const perms = await this.listPermissions(tenantId, roleId);
    return { ...role, permissions: perms };
  }

  async create(dto: CreateRoleDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const code = dto.code.toUpperCase();
    const existing = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.tenantId, tenantId), eq(roles.code, code)))
      .limit(1);
    if (existing[0]) {
      throw new AppError('CONFLICT', 'Role code already exists in this tenant', 409);
    }

    if (dto.permissionIds?.length) {
      await this.assertPermissionsExist(dto.permissionIds);
    }

    const [created] = await this.db
      .insert(roles)
      .values({
        tenantId,
        code,
        name: dto.name,
        description: dto.description ?? '',
      })
      .returning();

    if (!created) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create role', 500);
    }

    if (dto.permissionIds?.length) {
      await this.db.insert(rolePermissions).values(
        dto.permissionIds.map((permissionId) => ({
          tenantId,
          roleId: created.id,
          permissionId,
        })),
      );
      await this.audit.write({
        action: 'PERMISSION_CHANGED',
        resourceType: 'ROLE',
        resourceId: created.id,
        result: 'SUCCESS',
        metadata: { permissionIds: dto.permissionIds },
      });
    }

    await this.audit.write({
      action: 'ROLE_CREATED',
      resourceType: 'ROLE',
      resourceId: created.id,
      result: 'SUCCESS',
    });

    return created;
  }

  async update(roleId: string, dto: UpdateRoleDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findTenantRole(tenantId, roleId);
    const [updated] = await this.db
      .update(roles)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(roles.id, roleId), eq(roles.tenantId, tenantId)))
      .returning();

    await this.audit.write({
      action: 'ROLE_UPDATED',
      resourceType: 'ROLE',
      resourceId: roleId,
      result: 'SUCCESS',
    });
    return updated;
  }

  async getPermissions(roleId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findTenantRole(tenantId, roleId);
    return { items: await this.listPermissions(tenantId, roleId) };
  }

  async setPermissions(roleId: string, dto: SetRolePermissionsDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findTenantRole(tenantId, roleId);
    await this.assertPermissionsExist(dto.permissionIds);

    await this.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.tenantId, tenantId)));

    if (dto.permissionIds.length) {
      await this.db.insert(rolePermissions).values(
        dto.permissionIds.map((permissionId) => ({
          tenantId,
          roleId,
          permissionId,
        })),
      );
    }

    await this.audit.write({
      action: 'PERMISSION_CHANGED',
      resourceType: 'ROLE',
      resourceId: roleId,
      result: 'SUCCESS',
      metadata: { permissionIds: dto.permissionIds },
    });

    return { items: await this.listPermissions(tenantId, roleId) };
  }

  private async listPermissions(tenantId: string, roleId: string) {
    return this.db
      .select({
        id: permissions.id,
        resource: permissions.resource,
        action: permissions.action,
        description: permissions.description,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.tenantId, tenantId)));
  }

  private async findTenantRole(tenantId: string, roleId: string) {
    const [role] = await this.db
      .select()
      .from(roles)
      .where(and(eq(roles.id, roleId), eq(roles.tenantId, tenantId)))
      .limit(1);
    if (!role) {
      throw new AppError('NOT_FOUND', 'Role not found', 404);
    }
    return role;
  }

  private async assertPermissionsExist(permissionIds: string[]) {
    if (!permissionIds.length) return;
    const found = await this.db
      .select({ id: permissions.id })
      .from(permissions)
      .where(inArray(permissions.id, permissionIds));
    if (found.length !== permissionIds.length) {
      throw new AppError('INVALID_PERMISSION', 'One or more permissions are invalid', 400);
    }
  }
}
