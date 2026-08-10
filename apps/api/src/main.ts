import 'reflect-metadata';

import { assertProductionEnv, createLogger } from '@insuranex/observability';
import { NestFactory } from '@nestjs/core';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

import { AppModule } from './app.module';
import { resolveCorsOrigins } from './common/cors';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

const logger = createLogger({ service: 'api' });

async function bootstrap(): Promise<void> {
  assertProductionEnv(process.env);
  const app = await NestFactory.create(AppModule);
  const origins = resolveCorsOrigins();
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
      'Accept-Language',
      'X-Correlation-ID',
      'X-Request-ID',
    ],
    exposedHeaders: ['X-Correlation-ID', 'X-Request-ID'],
  });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  logger.info('api.started', { operation: 'bootstrap', status: 'success', port });
}

void bootstrap().catch((err) => {
  logger.error('api.bootstrap_failed', {
    operation: 'bootstrap',
    status: 'failure',
    errorCode: err instanceof Error ? err.message : 'BOOTSTRAP_FAILED',
  });
  process.exit(1);
});
