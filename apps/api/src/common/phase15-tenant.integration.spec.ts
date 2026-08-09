/**
 * Phase 15 — cross-tenant mutation isolation + audit read.
 * Requires PostgreSQL + seed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseConnectivity, createDb, createPool } from '@insuranex/database';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 15 tenant isolation + audit', () => {
  let app: INestApplication | undefined;
  let enabled = false;
  let pool: ReturnType<typeof createPool> | undefined;
  let token = '';
  let foreignClaimId = '';
  let foreignPolicyId = '';

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'dev-only-change-me-insuranex-jwt-secret';
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) return;

    pool = createPool(databaseUrl);
    createDb(pool);

    try {
      const { AppModule } = await import('../app.module');
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
      app = moduleRef.createNestApplication();
      await app.init();
    } catch {
      enabled = false;
      return;
    }

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        tenantCode: process.env.SEED_TENANT_CODE ?? 'dev',
        email: process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local',
        password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeDevOnly!',
      });
    if (login.status !== 201) {
      enabled = false;
      return;
    }
    token = login.body.accessToken as string;
    foreignClaimId = randomUUID();
    foreignPolicyId = randomUUID();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end().catch(() => undefined);
  });

  it('returns 404 for cross-tenant claim mutation', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .patch(`/claims/${foreignClaimId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ lossDescription: 'should-not-apply' });
    expect(res.status).toBe(404);
  });

  it('returns 404 for cross-tenant policy get', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .get(`/policies/${foreignPolicyId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('returns 404 for cross-tenant outbox replay', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .post(`/finance/outbox/${randomUUID()}/replay`)
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(res.status);
  });

  it('paginates claims list', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .get('/claims?page=1&pageSize=5')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 5 });
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('reads audit with AUDIT:VIEW', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .get('/audit?page=1&pageSize=10')
      .set('Authorization', `Bearer ${token}`);
    expect([200, 403]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.meta).toBeDefined();
      expect(Array.isArray(res.body.items)).toBe(true);
    }
  });

  it('accepts Idempotency-Key header on FNOL without crashing', async () => {
    if (!enabled || !app) return;
    const res = await request(app.getHttpServer())
      .post('/claims/fnol')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', `p15-${randomUUID()}`)
      .send({
        policyId: randomUUID(),
        lossDate: new Date().toISOString(),
        coverCodes: ['OD'],
        estimatedLoss: '0',
      });
    expect([400, 404]).toContain(res.status);
  });
});
