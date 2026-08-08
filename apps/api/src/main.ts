import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

import { AppModule } from './app.module';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { cors: true });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`[api] listening on http://localhost:${port}`);
}

void bootstrap();
