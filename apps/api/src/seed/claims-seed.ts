/**
 * Phase 10/11 — claim + payment number sequences per tenant.
 */
import { claimNumberSequences, paymentNumberSequences, type Database } from '@insuranex/database';
import { eq } from 'drizzle-orm';

export async function seedTenantClaims(db: Database, opts: { tenantId: string }): Promise<void> {
  const existing = await db
    .select()
    .from(claimNumberSequences)
    .where(eq(claimNumberSequences.tenantId, opts.tenantId))
    .limit(1);
  if (!existing[0]) {
    await db.insert(claimNumberSequences).values({
      tenantId: opts.tenantId,
      prefix: 'CLM',
      includeYear: true,
      padding: 6,
      lastSequence: 0,
      yearKey: new Date().getFullYear(),
    });
  }

  const paySeq = await db
    .select()
    .from(paymentNumberSequences)
    .where(eq(paymentNumberSequences.tenantId, opts.tenantId))
    .limit(1);
  if (!paySeq[0]) {
    await db.insert(paymentNumberSequences).values({
      tenantId: opts.tenantId,
      prefix: 'PAY',
      includeYear: true,
      padding: 6,
      lastSequence: 0,
      yearKey: new Date().getFullYear(),
    });
  }
}
