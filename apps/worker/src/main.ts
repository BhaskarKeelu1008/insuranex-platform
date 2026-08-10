/**
 * Phase 14 financial outbox + Phase 16 document jobs + Phase 18 notification deliveries.
 */
import { config as loadEnv } from 'dotenv';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';

import { createDb, createPool, documentNumberSequences } from '@insuranex/database';
import {
  claimDocumentJobs,
  createDocumentStorageFromEnv,
  createPdfRendererFromEnv,
  HtmlFallbackRenderer,
  loadDocumentJobRetryConfig,
  markDocumentJobFailure,
  processDocumentGenerationJob,
} from '@insuranex/document-engine';
import {
  claimFinancialEvents,
  loadOutboxRetryConfig,
  markFinancialEventFailure,
  processFinancialEventToJournal,
} from '@insuranex/finance-outbox';
import {
  claimNotificationDeliveries,
  createDefaultProviders,
  loadNotificationRetryConfig,
  markNotificationDeliveryFailure,
  processNotificationDelivery,
  publishNotificationEvent,
} from '@insuranex/notification-engine';
import { and, eq } from 'drizzle-orm';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

type WorkerStats = {
  startedAt: string;
  processed: number;
  succeeded: number;
  retried: number;
  dead: number;
  documentsProcessed: number;
  documentsSucceeded: number;
  notificationsProcessed: number;
  notificationsSucceeded: number;
  lastError: string | null;
  lastPollAt: string | null;
  healthy: boolean;
};

async function main(): Promise<void> {
  const env = process.env.NODE_ENV ?? 'development';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('[worker] DATABASE_URL is required');
    process.exit(1);
  }

  const workerId = process.env.WORKER_ID ?? `worker-${randomUUID().slice(0, 8)}`;
  const financeConfig = loadOutboxRetryConfig(process.env);
  const docConfig = loadDocumentJobRetryConfig(process.env);
  const notifConfig = loadNotificationRetryConfig(process.env);
  const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 3010) || 3010;
  const providers = createDefaultProviders();

  const pool = createPool(databaseUrl);
  const db = createDb(pool);
  const storage = createDocumentStorageFromEnv(process.env);
  let renderer = createPdfRendererFromEnv({
    ...process.env,
    DOCUMENT_PDF_RENDERER: process.env.DOCUMENT_PDF_RENDERER ?? 'html',
  });
  try {
    if ((process.env.DOCUMENT_PDF_RENDERER ?? 'html') === 'puppeteer') {
      renderer = createPdfRendererFromEnv(process.env);
    }
  } catch {
    renderer = new HtmlFallbackRenderer();
  }

  const stats: WorkerStats = {
    startedAt: new Date().toISOString(),
    processed: 0,
    succeeded: 0,
    retried: 0,
    dead: 0,
    documentsProcessed: 0,
    documentsSucceeded: 0,
    notificationsProcessed: 0,
    notificationsSucceeded: 0,
    lastError: null,
    lastPollAt: null,
    healthy: true,
  };

  const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/healthz') {
      const body = JSON.stringify({
        status: stats.healthy ? 'ok' : 'degraded',
        workerId,
        ...stats,
      });
      res.writeHead(stats.healthy ? 200 : 503, { 'content-type': 'application/json' });
      res.end(body);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(healthPort, () => {
    console.log(`[worker] health listening on :${healthPort} (${env}) workerId=${workerId}`);
  });

  let stopping = false;
  const shutdown = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    console.log('[worker] shutting down');
    server.close();
    await pool.end().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  console.log('[worker] finance + documents + notifications started');

  while (!stopping) {
    stats.lastPollAt = new Date().toISOString();
    try {
      const claimedFinance = await claimFinancialEvents(db, { workerId, config: financeConfig });
      for (const event of claimedFinance) {
        stats.processed += 1;
        try {
          await processFinancialEventToJournal(db, event, event.actorUserId);
          stats.succeeded += 1;
        } catch (err) {
          const outcome = await markFinancialEventFailure(db, { event, err, config: financeConfig });
          if (outcome === 'DEAD') stats.dead += 1;
          else stats.retried += 1;
          stats.lastError = err instanceof Error ? err.message : String(err);
        }
      }

      const claimedDocs = await claimDocumentJobs(db, { workerId, config: docConfig });
      for (const job of claimedDocs) {
        stats.documentsProcessed += 1;
        try {
          const result = await processDocumentGenerationJob(db, {
            job,
            storage,
            renderer,
            allocateDocumentNumber: async (tenantId, documentTypeCode) => {
              const year = new Date().getFullYear();
              return db.transaction(async (tx) => {
                let [seq] = await tx
                  .select()
                  .from(documentNumberSequences)
                  .where(
                    and(
                      eq(documentNumberSequences.tenantId, tenantId),
                      eq(documentNumberSequences.documentTypeCode, documentTypeCode),
                    ),
                  )
                  .for('update')
                  .limit(1);
                if (!seq) {
                  const [created] = await tx
                    .insert(documentNumberSequences)
                    .values({
                      tenantId,
                      documentTypeCode,
                      prefix: documentTypeCode.slice(0, 3).toUpperCase(),
                      includeYear: true,
                      padding: 6,
                      lastSequence: 0,
                      yearKey: year,
                    })
                    .returning();
                  seq = created!;
                }
                let next = seq.lastSequence + 1;
                let yearKey = seq.yearKey ?? year;
                if (seq.includeYear && yearKey !== year) {
                  next = 1;
                  yearKey = year;
                }
                await tx
                  .update(documentNumberSequences)
                  .set({ lastSequence: next, yearKey, updatedAt: new Date() })
                  .where(
                    and(
                      eq(documentNumberSequences.id, seq.id),
                      eq(documentNumberSequences.tenantId, tenantId),
                    ),
                  );
                const padded = String(next).padStart(seq.padding, '0');
                return seq.includeYear ? `${seq.prefix}-${yearKey}-${padded}` : `${seq.prefix}-${padded}`;
              });
            },
          });
          stats.documentsSucceeded += 1;
          if (result?.documentId) {
            await publishNotificationEvent(db, {
              tenantId: job.tenantId,
              eventCode: 'DOCUMENT_GENERATED',
              resourceType: job.sourceType,
              resourceId: job.sourceId,
              idempotencyKey: `DOCUMENT_GENERATED:${result.documentId}`,
              createdBy: job.requestedBy,
              context: {
                ownerUserId: job.requestedBy,
                recipientUserId: job.requestedBy,
                document: {
                  id: result.documentId,
                  typeCode: job.documentTypeCode,
                },
                notification: {
                  title: 'Document generated',
                  message: `${job.documentTypeCode} ready`,
                  eventCode: 'DOCUMENT_GENERATED',
                },
                route: { key: 'document.detail', params: { resourceId: result.documentId } },
              },
            }).catch(() => undefined);
          }
        } catch (err) {
          await markDocumentJobFailure(db, { job, err, config: docConfig });
          stats.lastError = err instanceof Error ? err.message : String(err);
        }
      }

      const claimedNotifs = await claimNotificationDeliveries(db, {
        workerId,
        config: notifConfig,
      });
      for (const delivery of claimedNotifs) {
        stats.notificationsProcessed += 1;
        try {
          await processNotificationDelivery(db, { delivery, providers });
          stats.notificationsSucceeded += 1;
        } catch (err) {
          await markNotificationDeliveryFailure(db, {
            delivery,
            err,
            config: notifConfig,
          });
          stats.lastError = err instanceof Error ? err.message : String(err);
        }
      }

      stats.healthy = true;
    } catch (err) {
      stats.healthy = false;
      stats.lastError = err instanceof Error ? err.message : String(err);
      console.error('[worker] poll failed', stats.lastError);
    }

    await sleep(
      Math.min(
        financeConfig.pollIntervalMs,
        docConfig.pollIntervalMs,
        notifConfig.pollIntervalMs,
      ),
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error('[worker] fatal', err);
  process.exit(1);
});
