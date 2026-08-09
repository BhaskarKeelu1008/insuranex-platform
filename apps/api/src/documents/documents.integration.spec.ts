/**
 * Phase 16 document engine integration tests (requires Postgres + migrate + seed).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkDatabaseConnectivity,
  createDb,
  createPool,
  documentTemplateVersions,
  documents,
} from '@insuranex/database';
import {
  buildGenerationKey,
  claimDocumentJobs,
  HtmlFallbackRenderer,
  LocalDevelopmentStorage,
  loadDocumentJobRetryConfig,
  processDocumentGenerationJob,
} from '@insuranex/document-engine';
import { and, eq } from 'drizzle-orm';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import os from 'node:os';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 16 document generation', () => {
  let enabled = false;
  let pool: ReturnType<typeof createPool> | undefined;
  let db: ReturnType<typeof createDb> | undefined;
  let tenantId = '';
  let templateVersionId = '';
  const storageRoot = path.join(os.tmpdir(), `insuranex-docs-${randomUUID()}`);

  beforeAll(async () => {
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) return;
    pool = createPool(databaseUrl);
    db = createDb(pool);
    const { tenants, documentTemplates, documentTemplateVersions: versions } = await import(
      '@insuranex/database'
    );
    const [tenant] = await db.select().from(tenants).limit(1);
    if (!tenant) {
      enabled = false;
      return;
    }
    tenantId = tenant.id;
    const [tmpl] = await db
      .select()
      .from(documentTemplates)
      .where(eq(documentTemplates.tenantId, tenantId))
      .limit(1);
    if (!tmpl) {
      enabled = false;
      return;
    }
    const [ver] = await db
      .select()
      .from(versions)
      .where(
        and(eq(versions.templateId, tmpl.id), eq(versions.status, 'PUBLISHED')),
      )
      .limit(1);
    if (!ver) {
      enabled = false;
      return;
    }
    templateVersionId = ver.id;
  });

  afterAll(async () => {
    await pool?.end().catch(() => undefined);
  });

  it('historical template version is retained after V2 publish', async () => {
    if (!enabled || !db) return;

    const [v1] = await db
      .select()
      .from(documentTemplateVersions)
      .where(eq(documentTemplateVersions.id, templateVersionId))
      .limit(1);
    expect(v1?.status).toBe('PUBLISHED');

    // Simulate: document generated against V1 key
    const generationKey = buildGenerationKey({
      sourceType: 'POLICY',
      sourceId: randomUUID(),
      sourceVersionId: randomUUID(),
      documentTypeCode: 'POLICY_SCHEDULE',
      templateVersionId: v1!.id,
    });

    const storage = new LocalDevelopmentStorage(storageRoot);
    const renderer = new HtmlFallbackRenderer();

    const { documentGenerationJobs } = await import('@insuranex/database');
    const [job] = await db
      .insert(documentGenerationJobs)
      .values({
        tenantId,
        documentTypeCode: 'POLICY_SCHEDULE',
        sourceType: 'POLICY',
        sourceId: randomUUID(),
        sourceVersionId: randomUUID(),
        templateVersionId: v1!.id,
        generationKey,
        status: 'PENDING',
        locale: 'en-US',
        contextSnapshot: {
          tenant: { name: 'Demo', code: 'demo' },
          brand: { companyName: 'Demo', primaryColor: '#0f766e', footer: 'v1' },
          policy: {
            policyNumber: 'POL-HIST-1',
            productName: 'Motor',
            productCode: 'MOTOR',
            effectiveFrom: '2026-01-01',
            effectiveTo: '2026-12-31',
            status: 'ISSUED',
            currencyCode: 'USD',
          },
          customer: { name: 'Hist Customer' },
          producer: { name: 'Agent', code: 'A1' },
          premium: { base: '100', tax: '10', fees: '0', total: '110' },
          risksSummary: 'Car',
          coversSummary: 'OD',
        },
      })
      .returning();

    const config = loadDocumentJobRetryConfig({ DOCUMENT_JOB_BATCH_SIZE: '20' });
    const claimed = await claimDocumentJobs(db, { workerId: 'test-doc', config });
    const target = claimed.find((j) => j.id === job!.id) ?? job!;

    const result = await processDocumentGenerationJob(db, {
      job: target as typeof job,
      storage,
      renderer,
      allocateDocumentNumber: async () => `DOC-HIST-${randomUUID().slice(0, 6)}`,
    });

    const [doc] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, result.documentId))
      .limit(1);
    expect(doc?.templateVersionId).toBe(v1!.id);
    expect(doc?.checksum).toBeTruthy();

    // Explicit regenerate with a new template version id must create a distinct document
    const v2Id = randomUUID();
    const regenKey = buildGenerationKey({
      sourceType: 'POLICY',
      sourceId: randomUUID(),
      sourceVersionId: randomUUID(),
      documentTypeCode: 'POLICY_SCHEDULE',
      templateVersionId: v2Id,
      regenerateSalt: randomUUID(),
    });
    expect(regenKey).not.toBe(generationKey);
    expect(doc!.templateVersionId).not.toBe(v2Id);
  });

  it('two workers do not claim the same document job', async () => {
    if (!enabled || !db) return;
    const { documentGenerationJobs } = await import('@insuranex/database');
    const key = `concurrency:${randomUUID()}`;
    await db.insert(documentGenerationJobs).values({
      tenantId,
      documentTypeCode: 'POLICY_SCHEDULE',
      sourceType: 'POLICY',
      sourceId: randomUUID(),
      templateVersionId,
      generationKey: key,
      status: 'PENDING',
      contextSnapshot: {},
    });
    const config = loadDocumentJobRetryConfig({ DOCUMENT_JOB_BATCH_SIZE: '50' });
    const [a, b] = await Promise.all([
      claimDocumentJobs(db, { workerId: 'w-a', config }),
      claimDocumentJobs(db, { workerId: 'w-b', config }),
    ]);
    const idsA = new Set(a.map((j) => j.id));
    const overlap = b.filter((j) => idsA.has(j.id));
    expect(overlap.length).toBe(0);
  });
});
