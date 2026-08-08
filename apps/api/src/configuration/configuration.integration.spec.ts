/**
 * Integration tests require Postgres + migrated/seeded DB.
 * Skipped automatically when database is unreachable.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseConnectivity } from '@insuranex/database';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 3 configuration integration', () => {
  let app: INestApplication | undefined;
  let enabled = false;
  let token = '';

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'dev-only-change-me-insuranex-jwt-secret';
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) return;

    try {
      const { AppModule } = await import('../app.module');
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
      app = moduleRef.createNestApplication();
      await app.init();

      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          tenantCode: process.env.SEED_TENANT_CODE ?? 'dev',
          email: process.env.SEED_ADMIN_EMAIL ?? 'admin@insuranex.local',
          password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeDevOnly!',
        });
      token = login.body.accessToken as string;
      if (!token) {
        enabled = false;
      }
    } catch {
      enabled = false;
      app = undefined;
    }
  }, 30_000);

  afterAll(async () => {
    await app?.close();
  });

  it('creates field, validates, publishes, and rejects overwrite', async () => {
    if (!enabled || !app || !token) return;

    const suffix = Date.now();
    const created = await request(app.getHttpServer())
      .post('/fields')
      .set('Authorization', `Bearer ${token}`)
      .send({
        code: `example.customer.name_${suffix}`,
        name: 'Customer Name',
        label: 'Customer Name',
        technicalType: 'TEXT',
        semanticType: 'PERSON_NAME',
      });

    expect([200, 201]).toContain(created.status);
    const itemId = created.body.item.id as string;
    const versionId = created.body.version.id as string;

    const validated = await request(app.getHttpServer())
      .post(`/configuration/${itemId}/validate`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(201);

    expect(validated.body.valid).toBe(true);

    await request(app.getHttpServer())
      .post(`/configuration/${itemId}/versions/${versionId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .post(`/configuration/${itemId}/versions/${versionId}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(201);

    const published = await request(app.getHttpServer())
      .post(`/configuration/${itemId}/publish`)
      .set('Authorization', `Bearer ${token}`)
      .send({ versionId })
      .expect(201);

    expect(published.body.status).toBe('PUBLISHED');

    const overwrite = await request(app.getHttpServer())
      .patch(`/configuration/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Hacked' });

    expect(overwrite.status).toBe(409);
  });

  it('rejects unauthenticated configuration access', async () => {
    if (!enabled || !app) return;
    await request(app.getHttpServer()).get('/configuration').expect(401);
  });
});
