import { Injectable } from '@nestjs/common';
import { checkDatabaseConnectivity } from '@insuranex/database';
import net from 'node:net';

export type HealthResponse = {
  status: 'ok' | 'degraded';
};

export type ReadinessResponse = {
  status: 'ok' | 'degraded';
  checks: {
    database: 'up' | 'down' | 'skipped';
    redis: 'up' | 'down' | 'skipped';
  };
};

@Injectable()
export class HealthService {
  getHealth(): HealthResponse {
    return { status: 'ok' };
  }

  getLiveness(): HealthResponse {
    return { status: 'ok' };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const databaseUrl = process.env.DATABASE_URL;
    const redisUrl = process.env.REDIS_URL;
    const nodeEnv = (process.env.NODE_ENV ?? 'development').toLowerCase();
    const requireDeps = nodeEnv === 'production' || nodeEnv === 'uat';

    const database = databaseUrl
      ? (await checkDatabaseConnectivity(databaseUrl))
        ? 'up'
        : 'down'
      : requireDeps
        ? 'down'
        : 'skipped';

    const redis = redisUrl
      ? (await this.checkRedisConnectivity(redisUrl))
        ? 'up'
        : 'down'
      : requireDeps
        ? 'down'
        : 'skipped';

    const status = database === 'down' || redis === 'down' ? 'degraded' : 'ok';

    return {
      status,
      checks: { database, redis },
    };
  }

  private async checkRedisConnectivity(redisUrl: string): Promise<boolean> {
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
        socket.once('timeout', () => onError(new Error('redis timeout')));
        socket.once('error', onError);
      });

      return true;
    } catch {
      return false;
    }
  }
}
