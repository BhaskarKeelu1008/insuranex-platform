import { Inject, Injectable } from '@nestjs/common';
import { auditLogs, type Database } from '@insuranex/database';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';

import { buildPageMeta, parsePageParams } from '../common/pagination';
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

const SENSITIVE_META = /password|secret|token|credential|authorization|stack|sql|connection/i;

function sanitizeMetadata(meta: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_META.test(key)) continue;
    out[key] = value;
  }
  return out;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async write(input: AuditWriteInput): Promise<void> {
    const ctx = RequestContext.tryGet();
    const metadata = sanitizeMetadata({
      ...(input.metadata ?? {}),
      ...(ctx?.correlationId ? { correlationId: ctx.correlationId } : {}),
      ...(ctx?.requestId ? { requestId: ctx.requestId } : {}),
    });
    await this.db.insert(auditLogs).values({
      tenantId: input.tenantId ?? ctx?.principal?.tenantId ?? null,
      actorUserId: input.actorUserId ?? ctx?.principal?.userId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      result: input.result,
      metadata,
      ipAddress: ctx?.ipAddress ?? null,
      userAgent: ctx?.userAgent ?? null,
    });
  }

  /**
   * Tenant-scoped audit read (Phase 15). Does not expose sensitive metadata keys.
   */
  async list(query: {
    page?: string | number;
    pageSize?: string | number;
    actor?: string;
    resource?: string;
    action?: string;
    from?: string;
    to?: string;
    correlationId?: string;
  }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query);
    const filters = [eq(auditLogs.tenantId, tenantId)];

    if (query.actor) filters.push(eq(auditLogs.actorUserId, query.actor));
    if (query.resource) filters.push(eq(auditLogs.resourceType, query.resource));
    if (query.action) filters.push(eq(auditLogs.action, query.action));
    if (query.from) {
      const from = new Date(query.from);
      if (!Number.isNaN(from.getTime())) filters.push(gte(auditLogs.createdAt, from));
    }
    if (query.to) {
      const to = new Date(query.to);
      if (!Number.isNaN(to.getTime())) filters.push(lte(auditLogs.createdAt, to));
    }
    if (query.correlationId) {
      filters.push(sql`${auditLogs.metadata}->>'correlationId' = ${query.correlationId}`);
    }

    const where = and(...filters);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(where);
    const total = countRow?.total ?? 0;

    const rows = await this.db
      .select({
        id: auditLogs.id,
        actorUserId: auditLogs.actorUserId,
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        resourceId: auditLogs.resourceId,
        result: auditLogs.result,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(pageSize)
      .offset(offset);

    return {
      items: rows.map((r) => ({
        ...r,
        metadata: sanitizeMetadata(r.metadata as Record<string, unknown>),
      })),
      meta: buildPageMeta(page, pageSize, total),
    };
  }
}
