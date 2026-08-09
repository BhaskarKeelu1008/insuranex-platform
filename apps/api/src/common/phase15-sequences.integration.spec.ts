/**
 * Phase 15 — concurrent number sequence allocation.
 * Requires PostgreSQL (pnpm infrastructure:up && pnpm db:migrate && pnpm db:seed).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkDatabaseConnectivity,
  claimNumberSequences,
  createDb,
  createPool,
  journalNumberSequences,
  paymentNumberSequences,
  policyNumberSequences,
  quoteNumberSequences,
} from '@insuranex/database';
import { eq } from 'drizzle-orm';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

async function allocateSequence(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  table: typeof quoteNumberSequences,
  tenantId: string,
): Promise<number> {
  return db.transaction(async (tx: typeof db) => {
    const [seq] = await tx.select().from(table).where(eq(table.tenantId, tenantId)).for('update').limit(1);
    if (!seq) throw new Error('sequence missing');
    const year = new Date().getFullYear();
    let next = seq.lastSequence + 1;
    let yearKey = seq.yearKey ?? year;
    if (seq.includeYear && yearKey !== year) {
      next = 1;
      yearKey = year;
    }
    await tx
      .update(table)
      .set({ lastSequence: next, yearKey, updatedAt: new Date() })
      .where(eq(table.id, seq.id));
    return next;
  });
}

describe('Phase 15 concurrent sequences', () => {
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

  async function assertUnique(table: typeof quoteNumberSequences, label: string) {
    if (!enabled || !db) return;
    const results = await Promise.all(
      Array.from({ length: 12 }, () => allocateSequence(db!, table, tenantId)),
    );
    expect(new Set(results).size, `${label} duplicates`).toBe(results.length);
  }

  it('allocates unique quote numbers under concurrency', async () => {
    await assertUnique(quoteNumberSequences, 'quote');
  });

  it('allocates unique policy numbers under concurrency', async () => {
    await assertUnique(policyNumberSequences, 'policy');
  });

  it('allocates unique claim numbers under concurrency', async () => {
    await assertUnique(claimNumberSequences, 'claim');
  });

  it('allocates unique payment numbers under concurrency', async () => {
    await assertUnique(paymentNumberSequences, 'payment');
  });

  it('allocates unique journal numbers under concurrency', async () => {
    await assertUnique(journalNumberSequences, 'journal');
  });
});
