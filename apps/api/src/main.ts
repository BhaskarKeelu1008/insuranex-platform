import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

import { AppModule } from './app.module';
import { resolveCorsOrigins } from './common/cors';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const origins = resolveCorsOrigins();
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'Accept-Language'],
  });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`[api] listening on http://localhost:${port}`);
}

void bootstrap();
