import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Inject } from '@nestjs/common';
import {
  permissions,
  rolePermissions,
  revokedTokens,
  roles,
  userRoles,
  users,
  type Database,
} from '@insuranex/database';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';

import { IS_PUBLIC_KEY } from '../common/auth.decorators';
import { RequestContext, type RequestPrincipal } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { permissionCode } from '@insuranex/authorization';

export type AccessTokenPayload = {
  sub: string;
  tenantId: string;
  email: string;
  jti: string;
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }

    const token = header.slice('Bearer '.length).trim();
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const [revoked] = await this.db
      .select()
      .from(revokedTokens)
      .where(eq(revokedTokens.jti, payload.jti))
      .limit(1);
    if (revoked) {
      throw new UnauthorizedException('Token has been revoked');
    }

    const [user] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.id, payload.sub), eq(users.tenantId, payload.tenantId)))
      .limit(1);

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User is not active');
    }

    const assigned = await this.db
      .select({
        roleCode: roles.code,
        resource: permissions.resource,
        action: permissions.action,
      })
      .from(userRoles)
      .innerJoin(roles, and(eq(roles.id, userRoles.roleId), eq(roles.tenantId, user.tenantId)))
      .innerJoin(
        rolePermissions,
        and(eq(rolePermissions.roleId, roles.id), eq(rolePermissions.tenantId, user.tenantId)),
      )
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(and(eq(userRoles.userId, user.id), eq(userRoles.tenantId, user.tenantId)));

    const roleCodes = [...new Set(assigned.map((row) => row.roleCode))];
    const permissionCodes = [
      ...new Set(assigned.map((row) => permissionCode(row.resource, row.action))),
    ];

    const principal: RequestPrincipal = {
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      roles: roleCodes,
      permissions: permissionCodes,
      jti: payload.jti,
    };

    const store = RequestContext.tryGet();
    if (store) {
      store.principal = principal;
    }

    (request as Request & { principal?: RequestPrincipal }).principal = principal;
    return true;
  }
}
