/**
 * Phase 14 financial outbox + Phase 16 document jobs + Phase 18 notification deliveries.
 */
import { assertProductionEnv, createLogger } from '@insuranex/observability';
import { config as loadEnv } from 'dotenv';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';

import { checkDatabaseConnectivity, createDb, createPool, documentNumberSequences } from '@insuranex/database';
import {
  claimDocumentJobs,
  createDocumentStorageFromEnv,
  createPdfRendererFromEnv,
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

const logger = createLogger({ service: 'worker' });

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
  lastSuccessAt: string | null;
  healthy: boolean;
};

async function main(): Promise<void> {
  assertProductionEnv(process.env, { role: 'worker' });
  const env = process.env.NODE_ENV ?? 'development';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.error('worker.missing_database_url', { operation: 'bootstrap', status: 'failure' });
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
  const renderer = createPdfRendererFromEnv(process.env);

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
    lastSuccessAt: null,
    healthy: true,
  };

  const writeJson = (res: http.ServerResponse, statusCode: number, body: unknown) => {
    res.writeHead(statusCode, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer((req, res) => {
    const url = req.url ?? '/';
    if (url === '/health' || url === '/healthz') {
      writeJson(res, stats.healthy ? 200 : 503, {
        status: stats.healthy ? 'ok' : 'degraded',
        workerId,
        ...stats,
      });
      return;
    }
    if (url === '/health/live') {
      writeJson(res, 200, { status: 'ok', workerId, startedAt: stats.startedAt });
      return;
    }
    if (url === '/health/ready') {
      void (async () => {
        const dbOk = await checkDatabaseConnectivity(databaseUrl);
        const ready = dbOk && stats.healthy;
        writeJson(res, ready ? 200 : 503, {
          status: ready ? 'ok' : 'degraded',
          workerId,
          checks: { database: dbOk ? 'up' : 'down', pollLoop: stats.healthy ? 'up' : 'down' },
          lastPollAt: stats.lastPollAt,
          lastSuccessAt: stats.lastSuccessAt,
        });
      })();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(healthPort, () => {
    logger.info('worker.health_listening', {
      operation: 'bootstrap',
      status: 'success',
      port: healthPort,
      workerId,
      env,
    });
  });

  let stopping = false;
  const shutdown = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info('worker.shutdown', { operation: 'shutdown', status: 'success', workerId });
    server.close();
    await pool.end().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  logger.info('worker.started', {
    operation: 'bootstrap',
    status: 'success',
    workerId,
  });

  while (!stopping) {
    stats.lastPollAt = new Date().toISOString();
    try {
      const claimedFinance = await claimFinancialEvents(db, { workerId, config: financeConfig });
      for (const event of claimedFinance) {
        stats.processed += 1;
        try {
          await processFinancialEventToJournal(db, event, event.actorUserId);
          stats.succeeded += 1;
          stats.lastSuccessAt = new Date().toISOString();
          logger.info('worker.finance.processed', {
            operation: 'finance.process',
            status: 'success',
            correlationId: event.correlationId ?? undefined,
            tenantId: event.tenantId,
          });
        } catch (err) {
          const outcome = await markFinancialEventFailure(db, { event, err, config: financeConfig });
          if (outcome === 'DEAD') stats.dead += 1;
          else stats.retried += 1;
          stats.lastError = err instanceof Error ? err.message : String(err);
          logger.error('worker.finance.failed', {
            operation: 'finance.process',
            status: 'failure',
            correlationId: event.correlationId ?? undefined,
            tenantId: event.tenantId,
            errorCode: outcome,
          });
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
          stats.lastSuccessAt = new Date().toISOString();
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
          stats.lastSuccessAt = new Date().toISOString();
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
      logger.error('worker.poll_failed', {
        operation: 'poll',
        status: 'failure',
        errorCode: 'WORKER_POLL_FAILED',
      });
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
  logger.error('worker.fatal', {
    operation: 'bootstrap',
    status: 'failure',
    errorCode: err instanceof Error ? err.message : 'FATAL',
  });
  process.exit(1);
});
