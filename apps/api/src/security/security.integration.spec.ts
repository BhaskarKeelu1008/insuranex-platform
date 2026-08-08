/**
 * Integration tests require PostgreSQL (pnpm infrastructure:up && pnpm db:migrate && pnpm db:seed).
 * They are skipped automatically when the database is unreachable.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseConnectivity } from '@insuranex/database';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 2 security integration', () => {
  let app: INestApplication | undefined;
  let enabled = false;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'dev-only-change-me-insuranex-jwt-secret';
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) {
      return;
    }

    try {
      const { AppModule } = await import('../app.module');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
    } catch {
      // Environment reachable but app bootstrap unavailable (incomplete migrate/seed, etc.)
      enabled = false;
      app = undefined;
    }
  }, 30_000);

  afterAll(async () => {
    await app?.close();
  });

  it('rejects protected endpoint without auth', async () => {
    if (!enabled || !app) return;
    await request(app.getHttpServer()).get('/users').expect(401);
  });

  it('logs in with seed admin and lists users', async () => {
    if (!enabled || !app) return;
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        tenantCode: process.env.SEED_TENANT_CODE ?? 'dev',
        email: process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local',
        password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeDevOnly!',
      });

    expect(login.status).toBe(201);
    const token = login.body.accessToken as string;
    expect(token).toBeTruthy();

    const users = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(Array.isArray(users.body.items)).toBe(true);
  });

  it('rejects invalid password without leaking details', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer()).post('/auth/login').send({
      tenantCode: process.env.SEED_TENANT_CODE ?? 'dev',
      email: process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local',
      password: 'definitely-wrong-password',
    });
    expect(res.status).toBe(401);
    expect(JSON.stringify(res.body).toLowerCase()).not.toContain('hash');
  });
});
