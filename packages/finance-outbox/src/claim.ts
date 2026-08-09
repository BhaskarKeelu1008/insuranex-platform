import type { Database } from '@insuranex/database';
import { sql } from 'drizzle-orm';

import type { OutboxRetryConfig } from './policy';

/** Row shape returned from SKIP LOCKED claim (snake_case mapped). */
export type ClaimedFinancialEvent = {
  id: string;
  tenantId: string;
  eventType: string;
  sourceModule: string;
  sourceId: string;
  idempotencyKey: string;
  transactionDate: Date;
  currencyCode: string;
  amount: string;
  status: string;
  processingStatus: string;
  journalId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
  actorUserId: string | null;
  attemptCount: number;
  availableAt: Date;
  lockedAt: Date | null;
  lockedBy: string | null;
  failedAt: Date | null;
  correlationId: string | null;
  aggregateType: string | null;
  aggregateId: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
};

/**
 * Atomically claim up to `batchSize` outbox events using SKIP LOCKED.
 * Marks them PROCESSING and bumps attempt_count inside a short transaction.
 * Does not hold locks while accounting runs.
 */
export async function claimFinancialEvents(
  db: Database,
  args: {
    workerId: string;
    config: OutboxRetryConfig;
    now?: Date;
  },
): Promise<ClaimedFinancialEvent[]> {
  const now = args.now ?? new Date();
  const staleBefore = new Date(now.getTime() - args.config.processingTimeoutMs);
  const batchSize = args.config.pollBatchSize;

  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM financial_events
        WHERE (
          (processing_status IN ('PENDING', 'RETRY') AND available_at <= ${now})
          OR (processing_status = 'PROCESSING' AND locked_at IS NOT NULL AND locked_at < ${staleBefore})
        )
        ORDER BY available_at ASC, created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${batchSize}
      )
      UPDATE financial_events fe
      SET
        processing_status = 'PROCESSING',
        attempt_count = fe.attempt_count + 1,
        locked_at = ${now},
        locked_by = ${args.workerId},
        updated_at = ${now},
        error_code = NULL,
        error_message = NULL
      FROM candidate
      WHERE fe.id = candidate.id
      RETURNING fe.*
    `);

    const rows = (result as { rows?: Record<string, unknown>[] }).rows ?? [];
    return rows.map(mapClaimedRow);
  });
}

function mapClaimedRow(row: Record<string, unknown>): ClaimedFinancialEvent {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    eventType: String(row.event_type),
    sourceModule: String(row.source_module),
    sourceId: String(row.source_id),
    idempotencyKey: String(row.idempotency_key),
    transactionDate: new Date(String(row.transaction_date)),
    currencyCode: String(row.currency_code),
    amount: String(row.amount),
    status: String(row.status),
    processingStatus: String(row.processing_status),
    journalId: row.journal_id == null ? null : String(row.journal_id),
    errorCode: row.error_code == null ? null : String(row.error_code),
    errorMessage: row.error_message == null ? null : String(row.error_message),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    actorUserId: row.actor_user_id == null ? null : String(row.actor_user_id),
    attemptCount: Number(row.attempt_count ?? 0),
    availableAt: new Date(String(row.available_at ?? Date.now())),
    lockedAt: row.locked_at == null ? null : new Date(String(row.locked_at)),
    lockedBy: row.locked_by == null ? null : String(row.locked_by),
    failedAt: row.failed_at == null ? null : new Date(String(row.failed_at)),
    correlationId: row.correlation_id == null ? null : String(row.correlation_id),
    aggregateType: row.aggregate_type == null ? null : String(row.aggregate_type),
    aggregateId: row.aggregate_id == null ? null : String(row.aggregate_id),
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at ?? Date.now())),
    processedAt: row.processed_at == null ? null : new Date(String(row.processed_at)),
  };
}
