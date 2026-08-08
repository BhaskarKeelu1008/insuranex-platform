import { Injectable } from '@nestjs/common';
import { can, type AuthzResult, type AuthzSubject } from '@insuranex/authorization';
import { AppError } from '@insuranex/shared';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';

@Injectable()
export class AuthorizationService {
  constructor(private readonly audit: AuditService) {}

  evaluate(resource: string, action: string): AuthzResult {
    const principal = RequestContext.requirePrincipal();
    const subject: AuthzSubject = {
      userId: principal.userId,
      tenantId: principal.tenantId,
      permissions: principal.permissions,
    };
    return can(subject, resource, action);
  }

  async assert(resource: string, action: string): Promise<void> {
    const result = this.evaluate(resource, action);
    if (result.decision === 'DENY') {
      const principal = RequestContext.requirePrincipal();
      await this.audit.write({
        action: 'AUTHORIZATION_DENIED',
        resourceType: resource,
        resourceId: null,
        result: 'DENIED',
        tenantId: principal.tenantId,
        actorUserId: principal.userId,
        metadata: { permission: result.permission, reasons: result.reasons },
      });
      throw new AppError('FORBIDDEN', 'You do not have permission to perform this action', 403);
    }
  }

  /** Evaluate against an explicit subject (jobs / tests). */
  canFor(subject: AuthzSubject, resource: string, action: string): AuthzResult {
    return can(subject, resource, action);
  }
}
