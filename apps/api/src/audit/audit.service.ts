import { Inject, Injectable } from '@nestjs/common';
import { auditLogs, type Database } from '@insuranex/database';

import { DATABASE } from '../database/database.tokens';
import { RequestContext } from '../common/request-context';

export type AuditWriteInput = {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  result: 'SUCCESS' | 'FAILURE' | 'DENIED';
  tenantId?: string | null;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AuditService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async write(input: AuditWriteInput): Promise<void> {
    const ctx = RequestContext.tryGet();
    await this.db.insert(auditLogs).values({
      tenantId: input.tenantId ?? ctx?.principal?.tenantId ?? null,
      actorUserId: input.actorUserId ?? ctx?.principal?.userId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      result: input.result,
      metadata: input.metadata ?? {},
      ipAddress: ctx?.ipAddress ?? null,
      userAgent: ctx?.userAgent ?? null,
    });
  }
}
