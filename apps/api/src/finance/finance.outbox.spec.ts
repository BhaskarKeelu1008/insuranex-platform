/**
 * Phase 14 — transactional outbox integration tests.
 * Requires PostgreSQL (pnpm infrastructure:up && pnpm db:migrate && pnpm db:seed).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseConnectivity, createDb, createPool, financialEvents, journals } from '@insuranex/database';
import {
  claimFinancialEvents,
  enqueueFinancialEvent,
  loadOutboxRetryConfig,
  markFinancialEventFailure,
  processFinancialEventToJournal,
  replayFinancialEvent,
} from '@insuranex/finance-outbox';
import { and, eq } from 'drizzle-orm';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 14 financial outbox', () => {
  let enabled = false;
  let pool: ReturnType<typeof createPool> | undefined;
  let db: ReturnType<typeof createDb> | undefined;
  let tenantId = '';

  beforeAll(async () => {
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) return;
    pool = createPool(databaseUrl);
    db = createDb(pool);
    const { tenants } = await import('@insuranex/database');
    const [tenant] = await db.select().from(tenants).limit(1);
    if (!tenant) {
      enabled = false;
      return;
    }
    tenantId = tenant.id;
  });

  afterAll(async () => {
    await pool?.end().catch(() => undefined);
  });

  it('policy-like enqueue survives when finance processing is unavailable, then posts exactly once', async () => {
    if (!enabled || !db) return;

    const sourceId = randomUUID();
    const idempotencyKey = `PREMIUM_WRITTEN:POLICY:${sourceId}`;

    // Simulate business TX: insert outbox event only (no journal)
    const enqueued = await db.transaction(async (tx) => {
      return enqueueFinancialEvent(tx, {
        tenantId,
        eventType: 'PREMIUM_WRITTEN',
        sourceModule: 'POLICY',
        sourceId,
        currencyCode: 'USD',
        amount: '1000.00',
        tax: '0',
        fee: '0',
        idempotencyKey,
        metadata: { policyId: sourceId, aggregateType: 'POLICY', aggregateId: sourceId },
      });
    });

    expect(enqueued.created).toBe(true);
    expect(enqueued.event.processingStatus).toBe('PENDING');
    expect(enqueued.event.journalId).toBeNull();

    // Finance unavailable → mark RETRY/DEAD path via failure helper after claim
    const config = loadOutboxRetryConfig({
      FINANCE_OUTBOX_MAX_ATTEMPTS: '3',
      FINANCE_OUTBOX_BACKOFF_MS: '1,1,1',
      FINANCE_OUTBOX_BATCH_SIZE: '50',
    });
    let target = (
      await claimFinancialEvents(db, { workerId: 'test-worker-a', config })
    ).find((e) => e.id === enqueued.event.id);
    // Drain older PENDING backlog if present (parallel test suites / leftover seed traffic).
    for (let i = 0; !target && i < 20; i++) {
      target = (
        await claimFinancialEvents(db, { workerId: `test-worker-a-${i}`, config })
      ).find((e) => e.id === enqueued.event.id);
    }
    expect(target).toBeTruthy();

    await markFinancialEventFailure(db, {
      event: target!,
      err: new Error('ECONNRESET: finance unavailable'),
      config,
    });

    const [afterFail] = await db
      .select()
      .from(financialEvents)
      .where(eq(financialEvents.id, enqueued.event.id))
      .limit(1);
    expect(afterFail?.processingStatus).toBe('RETRY');
    expect(afterFail?.journalId).toBeNull();

    // Make available immediately and process successfully
    await db
      .update(financialEvents)
      .set({ availableAt: new Date(), processingStatus: 'PENDING' })
      .where(eq(financialEvents.id, enqueued.event.id));

    let target2 = (
      await claimFinancialEvents(db, { workerId: 'test-worker-b', config })
    ).find((e) => e.id === enqueued.event.id);
    for (let i = 0; !target2 && i < 20; i++) {
      target2 = (
        await claimFinancialEvents(db, { workerId: `test-worker-b-${i}`, config })
      ).find((e) => e.id === enqueued.event.id);
    }
    expect(target2).toBeTruthy();

    const { journalId } = await processFinancialEventToJournal(db, target2!, null);
    expect(journalId).toBeTruthy();

    const [processed] = await db
      .select()
      .from(financialEvents)
      .where(eq(financialEvents.id, enqueued.event.id))
      .limit(1);
    expect(processed?.processingStatus).toBe('PROCESSED');
    expect(processed?.journalId).toBe(journalId);

    // Idempotent reprocess
    const again = await processFinancialEventToJournal(db, processed!, null);
    expect(again.journalId).toBe(journalId);

    const journalRows = await db
      .select()
      .from(journals)
      .where(and(eq(journals.tenantId, tenantId), eq(journals.financialEventId, enqueued.event.id)));
    expect(journalRows.length).toBe(1);
  });

  it('rolls back outbox when business transaction rolls back', async () => {
    if (!enabled || !db) return;
    const sourceId = randomUUID();
    const key = `TEST_ROLLBACK:POLICY:${sourceId}`;

    await expect(
      db.transaction(async (tx) => {
        await enqueueFinancialEvent(tx, {
          tenantId,
          eventType: 'PREMIUM_WRITTEN',
          sourceModule: 'POLICY',
          sourceId,
          currencyCode: 'USD',
          amount: '50.00',
          idempotencyKey: key,
        });
        throw new Error('FORCE_ROLLBACK');
      }),
    ).rejects.toThrow('FORCE_ROLLBACK');

    const [row] = await db
      .select()
      .from(financialEvents)
      .where(and(eq(financialEvents.tenantId, tenantId), eq(financialEvents.idempotencyKey, key)))
      .limit(1);
    expect(row).toBeUndefined();
  });

  it('marks NON_RETRYABLE failures as DEAD and supports replay', async () => {
    if (!enabled || !db) return;
    const sourceId = randomUUID();
    const key = `TEST_DEAD:CLAIM:${sourceId}`;
    const { event } = await enqueueFinancialEvent(db, {
      tenantId,
      eventType: 'CLAIM_RESERVE_CREATED',
      sourceModule: 'CLAIM',
      sourceId,
      currencyCode: 'USD',
      amount: '10.00',
      idempotencyKey: key,
    });

    const config = loadOutboxRetryConfig({ FINANCE_OUTBOX_MAX_ATTEMPTS: '8', FINANCE_OUTBOX_BATCH_SIZE: '5' });
    await db
      .update(financialEvents)
      .set({ processingStatus: 'PROCESSING', attemptCount: 1, lockedBy: 't', lockedAt: new Date() })
      .where(eq(financialEvents.id, event.id));

    const [locked] = await db.select().from(financialEvents).where(eq(financialEvents.id, event.id)).limit(1);
    const outcome = await markFinancialEventFailure(db, {
      event: locked!,
      err: new Error('ACCOUNTING_RULE_NOT_FOUND'),
      config,
    });
    expect(outcome).toBe('DEAD');

    const replayed = await replayFinancialEvent(db, { tenantId, eventId: event.id });
    expect(replayed.processingStatus).toBe('PENDING');
    expect(replayed.attemptCount).toBe(0);
    expect(replayed.idempotencyKey).toBe(key);
  });

  it('two workers cannot claim the same event', async () => {
    if (!enabled || !db) return;
    const sourceId = randomUUID();
    await enqueueFinancialEvent(db, {
      tenantId,
      eventType: 'PREMIUM_WRITTEN',
      sourceModule: 'POLICY',
      sourceId,
      currencyCode: 'USD',
      amount: '25.00',
      idempotencyKey: `PREMIUM_WRITTEN:POLICY:${sourceId}`,
    });

    const config = loadOutboxRetryConfig({ FINANCE_OUTBOX_BATCH_SIZE: '50' });
    const [a, b] = await Promise.all([
      claimFinancialEvents(db, { workerId: 'w-a', config }),
      claimFinancialEvents(db, { workerId: 'w-b', config }),
    ]);
    const idsA = new Set(a.map((e) => e.id));
    const overlap = b.filter((e) => idsA.has(e.id));
    expect(overlap.length).toBe(0);
  });
});
