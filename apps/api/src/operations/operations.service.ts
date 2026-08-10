import { Inject, Injectable } from '@nestjs/common';
import {
  checkDatabaseConnectivity,
  documentGenerationJobs,
  financialEvents,
  notificationDeliveries,
  type Database,
} from '@insuranex/database';
import { eq, sql } from 'drizzle-orm';
import net from 'node:net';

import { DATABASE } from '../database/database.tokens';
import { RequestContext } from '../common/request-context';

@Injectable()
export class OperationsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async getPlatformStatus() {
    RequestContext.requirePrincipal();
    const databaseUrl = process.env.DATABASE_URL;
    const redisUrl = process.env.REDIS_URL;
    const workerUrl = process.env.WORKER_HEALTH_URL ?? 'http://127.0.0.1:3010/health';

    const database = databaseUrl
      ? (await checkDatabaseConnectivity(databaseUrl))
        ? 'up'
        : 'down'
      : 'skipped';
    const redis = redisUrl ? ((await this.probeTcp(redisUrl)) ? 'up' : 'down') : 'skipped';
    const worker = await this.probeWorker(workerUrl);

    const [outbox] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'PENDING')`,
        processing: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'PROCESSING')`,
        dead: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'DEAD')`,
        retry: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'RETRY')`,
      })
      .from(financialEvents);

    const [docs] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${documentGenerationJobs.status} = 'PENDING')`,
        failed: sql<number>`count(*) filter (where ${documentGenerationJobs.status} = 'FAILED')`,
        retry: sql<number>`count(*) filter (where ${documentGenerationJobs.status} = 'RETRY')`,
      })
      .from(documentGenerationJobs);

    const [notifs] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${notificationDeliveries.status} = 'PENDING')`,
        failed: sql<number>`count(*) filter (where ${notificationDeliveries.status} = 'FAILED')`,
        retry: sql<number>`count(*) filter (where ${notificationDeliveries.status} = 'RETRY')`,
      })
      .from(notificationDeliveries);

    return {
      api: { status: database === 'down' || redis === 'down' ? 'degraded' : 'ok' },
      checks: { database, redis, worker: worker.status },
      worker,
      queues: {
        financeOutbox: {
          pending: Number(outbox?.pending ?? 0),
          processing: Number(outbox?.processing ?? 0),
          retry: Number(outbox?.retry ?? 0),
          dead: Number(outbox?.dead ?? 0),
        },
        documentJobs: {
          pending: Number(docs?.pending ?? 0),
          retry: Number(docs?.retry ?? 0),
          failed: Number(docs?.failed ?? 0),
        },
        notificationDeliveries: {
          pending: Number(notifs?.pending ?? 0),
          retry: Number(notifs?.retry ?? 0),
          failed: Number(notifs?.failed ?? 0),
        },
      },
      generatedAt: new Date().toISOString(),
    };
  }

  async getTenantQueueStatus() {
    const { tenantId } = RequestContext.requirePrincipal();
    const [outbox] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'PENDING')`,
        dead: sql<number>`count(*) filter (where ${financialEvents.processingStatus} = 'DEAD')`,
      })
      .from(financialEvents)
      .where(eq(financialEvents.tenantId, tenantId));

    const [docs] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${documentGenerationJobs.status} = 'PENDING')`,
        failed: sql<number>`count(*) filter (where ${documentGenerationJobs.status} = 'FAILED')`,
      })
      .from(documentGenerationJobs)
      .where(eq(documentGenerationJobs.tenantId, tenantId));

    const [notifs] = await this.db
      .select({
        pending: sql<number>`count(*) filter (where ${notificationDeliveries.status} = 'PENDING')`,
        failed: sql<number>`count(*) filter (where ${notificationDeliveries.status} = 'FAILED')`,
      })
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.tenantId, tenantId));

    return {
      tenantId,
      financeOutbox: {
        pending: Number(outbox?.pending ?? 0),
        dead: Number(outbox?.dead ?? 0),
      },
      documentJobs: {
        pending: Number(docs?.pending ?? 0),
        failed: Number(docs?.failed ?? 0),
      },
      notificationDeliveries: {
        pending: Number(notifs?.pending ?? 0),
        failed: Number(notifs?.failed ?? 0),
      },
      generatedAt: new Date().toISOString(),
    };
  }

  private async probeWorker(url: string): Promise<{
    status: 'up' | 'down' | 'skipped';
    lastPollAt?: string | null;
    healthy?: boolean;
  }> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      const json = (await res.json().catch(() => ({}))) as {
        healthy?: boolean;
        lastPollAt?: string | null;
      };
      return {
        status: res.ok && json.healthy !== false ? 'up' : 'down',
        healthy: json.healthy,
        lastPollAt: json.lastPollAt ?? null,
      };
    } catch {
      return { status: 'down' };
    }
  }

  private async probeTcp(redisUrl: string): Promise<boolean> {
    try {
      const url = new URL(redisUrl);
      const host = url.hostname || 'localhost';
      const port = Number(url.port || 6379);
      await new Promise<void>((resolve, reject) => {
        const socket = net.connect({ host, port });
        const onError = (error: Error) => {
          socket.destroy();
          reject(error);
        };
        socket.setTimeout(2000);
        socket.once('connect', () => {
          socket.end();
          resolve();
        });
        socket.once('timeout', () => onError(new Error('timeout')));
        socket.once('error', onError);
      });
      return true;
    } catch {
      return false;
    }
  }
}
