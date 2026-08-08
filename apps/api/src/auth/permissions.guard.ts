import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../common/auth.decorators';
import { AuthorizationService } from '../authorization/authorization.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: AuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) {
      return true;
    }

    for (const code of required) {
      const [resource, action] = code.split(':');
      if (!resource || !action) {
        continue;
      }
      const result = this.authorization.evaluate(resource, action);
      if (result.decision === 'ALLOW') {
        return true;
      }
    }

    const fallback = required[0] ?? 'UNKNOWN:UNKNOWN';
    const [resource, action] = fallback.split(':');
    await this.authorization.assert(resource ?? 'UNKNOWN', action ?? 'UNKNOWN');
    return false;
  }
}
