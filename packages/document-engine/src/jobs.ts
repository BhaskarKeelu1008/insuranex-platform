/**
 * Durable document generation job claim/process helpers (PostgreSQL SKIP LOCKED).
 * Separate from financial_events / finance-outbox.
 */
import {
  documentGenerationJobs,
  documents,
  documentTemplateVersions,
  documentTemplates,
  type Database,
} from '@insuranex/database';
import { and, eq, sql } from 'drizzle-orm';

import {
  DOCUMENT_RENDERER_UNAVAILABLE,
  isChromeUnavailableFailure,
  isDocumentRendererUnavailableError,
} from './renderer';

export type DocumentJobRetryConfig = {
  maxAttempts: number;
  pollBatchSize: number;
  pollIntervalMs: number;
  processingTimeoutMs: number;
  backoffMs: number[];
};

export function loadDocumentJobRetryConfig(env: NodeJS.ProcessEnv = process.env): DocumentJobRetryConfig {
  const backoff = (env.DOCUMENT_JOB_BACKOFF_MS ?? '1000,5000,15000,60000')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return {
    maxAttempts: Math.max(1, Number(env.DOCUMENT_JOB_MAX_ATTEMPTS ?? 8) || 8),
    pollBatchSize: Math.max(1, Number(env.DOCUMENT_JOB_BATCH_SIZE ?? 10) || 10),
    pollIntervalMs: Math.max(200, Number(env.DOCUMENT_JOB_POLL_MS ?? 2000) || 2000),
    processingTimeoutMs: Math.max(5000, Number(env.DOCUMENT_JOB_TIMEOUT_MS ?? 120_000) || 120_000),
    backoffMs: backoff.length ? backoff : [1000, 5000, 15000, 60000],
  };
}

export function buildGenerationKey(parts: {
  sourceType: string;
  sourceId: string;
  sourceVersionId?: string | null;
  documentTypeCode: string;
  templateVersionId: string;
  regenerateSalt?: string | null;
}): string {
  const base = [
    parts.documentTypeCode,
    parts.sourceType,
    parts.sourceId,
    parts.sourceVersionId ?? '',
    parts.templateVersionId,
  ].join(':');
  return parts.regenerateSalt ? `${base}:regen:${parts.regenerateSalt}` : base;
}

export type ClaimedDocumentJob = typeof documentGenerationJobs.$inferSelect;

export async function claimDocumentJobs(
  db: Database,
  args: { workerId: string; config: DocumentJobRetryConfig; now?: Date },
): Promise<ClaimedDocumentJob[]> {
  const now = args.now ?? new Date();
  const staleBefore = new Date(now.getTime() - args.config.processingTimeoutMs);
  const batchSize = args.config.pollBatchSize;

  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM document_generation_jobs
        WHERE (
          (status IN ('PENDING', 'RETRY') AND available_at <= ${now})
          OR (status = 'PROCESSING' AND locked_at IS NOT NULL AND locked_at < ${staleBefore})
        )
        ORDER BY available_at ASC, created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${batchSize}
      )
      UPDATE document_generation_jobs j
      SET
        status = 'PROCESSING',
        attempt_count = j.attempt_count + 1,
        locked_at = ${now},
        locked_by = ${args.workerId},
        updated_at = ${now},
        error_code = NULL,
        error_message = NULL
      FROM candidate
      WHERE j.id = candidate.id
      RETURNING j.*
    `);
    const rows = (result as { rows?: Record<string, unknown>[] }).rows ?? [];
    return rows.map(mapJobRow);
  });
}

function mapJobRow(row: Record<string, unknown>): ClaimedDocumentJob {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    documentTypeCode: String(row.document_type_code),
    sourceType: String(row.source_type),
    sourceId: String(row.source_id),
    sourceVersionId: row.source_version_id == null ? null : String(row.source_version_id),
    locale: row.locale == null ? null : String(row.locale),
    regenerateOfDocumentId:
      row.regenerate_of_document_id == null ? null : String(row.regenerate_of_document_id),
    templateVersionId: row.template_version_id == null ? null : String(row.template_version_id),
    generationKey: String(row.generation_key),
    status: String(row.status) as ClaimedDocumentJob['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    availableAt: new Date(String(row.available_at)),
    lockedAt: row.locked_at == null ? null : new Date(String(row.locked_at)),
    lockedBy: row.locked_by == null ? null : String(row.locked_by),
    processedAt: row.processed_at == null ? null : new Date(String(row.processed_at)),
    documentId: row.document_id == null ? null : String(row.document_id),
    errorCode: row.error_code == null ? null : String(row.error_code),
    errorMessage: row.error_message == null ? null : String(row.error_message),
    requestedBy: row.requested_by == null ? null : String(row.requested_by),
    correlationId: row.correlation_id == null ? null : String(row.correlation_id),
    contextSnapshot: (row.context_snapshot as Record<string, unknown>) ?? {},
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
  };
}

export async function markDocumentJobFailure(
  db: Database,
  args: { job: ClaimedDocumentJob; err: unknown; config: DocumentJobRetryConfig },
): Promise<'RETRY' | 'FAILED'> {
  const rendererUnavailable =
    isDocumentRendererUnavailableError(args.err) || isChromeUnavailableFailure(args.err);
  const rawMessage = args.err instanceof Error ? args.err.message : String(args.err);
  const message = rendererUnavailable
    ? `${DOCUMENT_RENDERER_UNAVAILABLE}: PDF renderer is unavailable`
    : rawMessage;
  const code = rendererUnavailable
    ? DOCUMENT_RENDERER_UNAVAILABLE
    : message.slice(0, 64);
  const now = new Date();
  const attempts = args.job.attemptCount;
  const nonRetryable =
    rendererUnavailable ||
    /UNSAFE_TEMPLATE|UNKNOWN_VARIABLE|NOT_FOUND|VALIDATION|DOCUMENT_RENDERER_UNAVAILABLE/i.test(
      message,
    );
  if (nonRetryable || attempts >= args.config.maxAttempts) {
    await db
      .update(documentGenerationJobs)
      .set({
        status: 'FAILED',
        lockedAt: null,
        lockedBy: null,
        errorCode: code,
        errorMessage: message.slice(0, 2000),
        updatedAt: now,
      })
      .where(
        and(eq(documentGenerationJobs.id, args.job.id), eq(documentGenerationJobs.tenantId, args.job.tenantId)),
      );
    return 'FAILED';
  }
  const delay = args.config.backoffMs[Math.min(attempts - 1, args.config.backoffMs.length - 1)] ?? 5000;
  await db
    .update(documentGenerationJobs)
    .set({
      status: 'RETRY',
      availableAt: new Date(now.getTime() + delay),
      lockedAt: null,
      lockedBy: null,
      errorCode: code,
      errorMessage: message.slice(0, 2000),
      updatedAt: now,
    })
    .where(
      and(eq(documentGenerationJobs.id, args.job.id), eq(documentGenerationJobs.tenantId, args.job.tenantId)),
    );
  return 'RETRY';
}

export async function loadPublishedTemplateVersion(
  db: Database,
  args: { tenantId: string; templateVersionId: string },
) {
  const [version] = await db
    .select()
    .from(documentTemplateVersions)
    .where(
      and(
        eq(documentTemplateVersions.id, args.templateVersionId),
        eq(documentTemplateVersions.tenantId, args.tenantId),
      ),
    )
    .limit(1);
  if (!version) return null;
  const [template] = await db
    .select()
    .from(documentTemplates)
    .where(and(eq(documentTemplates.id, version.templateId), eq(documentTemplates.tenantId, args.tenantId)))
    .limit(1);
  return { version, template: template ?? null };
}

export async function findDocumentByGenerationKey(
  db: Database,
  args: { tenantId: string; generationKey: string },
) {
  const [row] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.tenantId, args.tenantId), eq(documents.generationKey, args.generationKey)))
    .limit(1);
  return row ?? null;
}
