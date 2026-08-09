/**
 * Phase 14 — Financial outbox worker.
 * Claims PENDING/RETRY financial_events with FOR UPDATE SKIP LOCKED and posts journals.
 */
import { config as loadEnv } from 'dotenv';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';

import { createDb, createPool } from '@insuranex/database';
import {
  claimFinancialEvents,
  loadOutboxRetryConfig,
  markFinancialEventFailure,
  processFinancialEventToJournal,
} from '@insuranex/finance-outbox';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

type WorkerStats = {
  startedAt: string;
  processed: number;
  succeeded: number;
  retried: number;
  dead: number;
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
  const config = loadOutboxRetryConfig(process.env);
  const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 3010) || 3010;

  const pool = createPool(databaseUrl);
  const db = createDb(pool);

  const stats: WorkerStats = {
    startedAt: new Date().toISOString(),
    processed: 0,
    succeeded: 0,
    retried: 0,
    dead: 0,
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
        config: {
          maxAttempts: config.maxAttempts,
          pollBatchSize: config.pollBatchSize,
          pollIntervalMs: config.pollIntervalMs,
        },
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

  console.log(
    `[worker] outbox processor started maxAttempts=${config.maxAttempts} batch=${config.pollBatchSize} pollMs=${config.pollIntervalMs}`,
  );

  while (!stopping) {
    stats.lastPollAt = new Date().toISOString();
    try {
      const claimed = await claimFinancialEvents(db, { workerId, config });
      for (const event of claimed) {
        stats.processed += 1;
        const logBase = {
          eventId: event.id,
          tenantId: event.tenantId,
          eventType: event.eventType,
          aggregateId: event.aggregateId,
          attempt: event.attemptCount,
          correlationId: event.correlationId,
        };
        console.log('[worker] EVENT_PROCESSING', JSON.stringify(logBase));
        try {
          const { journalId } = await processFinancialEventToJournal(db, event, event.actorUserId);
          stats.succeeded += 1;
          console.log(
            '[worker] EVENT_PROCESSED',
            JSON.stringify({ ...logBase, status: 'PROCESSED', journalId }),
          );
        } catch (err) {
          const outcome = await markFinancialEventFailure(db, { event, err, config });
          if (outcome === 'DEAD') stats.dead += 1;
          else stats.retried += 1;
          const message = err instanceof Error ? err.message : String(err);
          stats.lastError = message;
          console.error(
            '[worker] EVENT_FAILURE',
            JSON.stringify({ ...logBase, status: outcome, error: message.slice(0, 500) }),
          );
        }
      }
      stats.healthy = true;
    } catch (err) {
      stats.healthy = false;
      stats.lastError = err instanceof Error ? err.message : String(err);
      console.error('[worker] poll failed', stats.lastError);
    }

    await sleep(config.pollIntervalMs);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error('[worker] fatal', err);
  process.exit(1);
});
