import { buildFinancialEventIdempotencyKey } from '@insuranex/accounting-engine';
import { auditLogs, financialEvents, type Database } from '@insuranex/database';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

export type DbExecutor = Pick<Database, 'select' | 'insert' | 'update' | 'execute'>;

export type EnqueueFinancialEventInput = {
  tenantId: string;
  userId?: string | null;
  eventType: string;
  sourceModule: string;
  sourceId: string;
  currencyCode: string;
  amount: string;
  idempotencyKey?: string;
  transactionDate?: Date | string;
  tax?: string;
  fee?: string;
  adjustment?: string;
  metadata?: Record<string, unknown>;
  correlationId?: string | null;
  aggregateType?: string | null;
  aggregateId?: string | null;
};

export type EnqueueFinancialEventResult = {
  event: typeof financialEvents.$inferSelect;
  idempotent: boolean;
  created: boolean;
};

/**
 * Insert a PENDING financial outbox event inside the caller's DB transaction.
 * Does NOT post journals — the worker processes asynchronously.
 */
export async function enqueueFinancialEvent(
  db: DbExecutor,
  input: EnqueueFinancialEventInput,
): Promise<EnqueueFinancialEventResult> {
  const idempotencyKey =
    input.idempotencyKey ??
    buildFinancialEventIdempotencyKey({
      eventType: input.eventType,
      sourceModule: input.sourceModule,
      sourceId: input.sourceId,
    });

  const [existing] = await db
    .select()
    .from(financialEvents)
    .where(and(eq(financialEvents.tenantId, input.tenantId), eq(financialEvents.idempotencyKey, idempotencyKey)))
    .limit(1);
  if (existing) {
    return { event: existing, idempotent: true, created: false };
  }

  const txnDate =
    input.transactionDate instanceof Date
      ? input.transactionDate
      : input.transactionDate
        ? new Date(input.transactionDate)
        : new Date();

  const correlationId = input.correlationId ?? randomUUID();
  const aggregateType = input.aggregateType ?? input.sourceModule;
  const aggregateId = input.aggregateId ?? input.sourceId;

  try {
    const [event] = await db
      .insert(financialEvents)
      .values({
        tenantId: input.tenantId,
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        sourceId: input.sourceId,
        idempotencyKey,
        transactionDate: txnDate,
        currencyCode: input.currencyCode,
        amount: input.amount,
        status: 'PENDING',
        processingStatus: 'PENDING',
        attemptCount: 0,
        availableAt: new Date(),
        correlationId,
        aggregateType,
        aggregateId,
        metadata: {
          ...(input.metadata ?? {}),
          ...(input.adjustment != null ? { adjustment: input.adjustment } : {}),
          ...(input.tax != null ? { tax: input.tax } : {}),
          ...(input.fee != null ? { fee: input.fee } : {}),
        },
        actorUserId: input.userId ?? null,
      })
      .returning();

    await db.insert(auditLogs).values({
      tenantId: input.tenantId,
      actorUserId: input.userId ?? null,
      action: 'EVENT_CREATED',
      resourceType: 'FINANCIAL_EVENT',
      resourceId: event!.id,
      result: 'SUCCESS',
      metadata: {
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        sourceId: input.sourceId,
        correlationId,
        // omit full monetary payload from audit metadata
      },
    });

    return { event: event!, idempotent: false, created: true };
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
      const [again] = await db
        .select()
        .from(financialEvents)
        .where(
          and(eq(financialEvents.tenantId, input.tenantId), eq(financialEvents.idempotencyKey, idempotencyKey)),
        )
        .limit(1);
      if (again) return { event: again, idempotent: true, created: false };
    }
    throw err;
  }
}
