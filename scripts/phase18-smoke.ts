/**
 * Phase 18 live smoke: publish POLICY_ISSUED twice (idempotency) + process deliveries.
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { createDb, createPool, tenants, users } from '@insuranex/database';
import {
  claimNotificationDeliveries,
  createDefaultProviders,
  loadNotificationRetryConfig,
  processNotificationDelivery,
  publishNotificationEvent,
} from '@insuranex/notification-engine';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../.env') });

async function main() {
  const pool = createPool(process.env.DATABASE_URL!);
  const db = createDb(pool);
  try {
    const [tenant] = await db.select().from(tenants).where(eq(tenants.code, 'dev')).limit(1);
    if (!tenant) throw new Error('Tenant A (dev) missing — run seed');
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.tenantId, tenant.id))
      .limit(1);
    if (!admin) throw new Error('Admin user missing');

    const policyId = randomUUID();
    const key = `POLICY_ISSUED:${policyId}:v1`;
    const ctx = {
      ownerUserId: admin.id,
      ownerUserEmail: admin.email,
      customerEmail: admin.email,
      recipientUserId: admin.id,
      userEmails: { [admin.id]: admin.email },
      policy: {
        policyNumber: 'POL-SMOKE-001',
        premium: '100000',
        currencyCode: 'USD',
        status: 'ISSUED',
      },
      customer: { name: 'Smoke Customer', firstName: 'Smoke' },
      brand: { companyName: tenant.name },
      notification: { title: 'Policy issued', message: 'Smoke test', eventCode: 'POLICY_ISSUED' },
      route: { key: 'policy.detail', params: { resourceId: policyId } },
    };

    const first = await publishNotificationEvent(db, {
      tenantId: tenant.id,
      eventCode: 'POLICY_ISSUED',
      resourceType: 'POLICY',
      resourceId: policyId,
      idempotencyKey: key,
      context: ctx,
      brandSnapshot: { brand: { companyName: tenant.name, primaryColor: '#0b3a5b' } },
      createdBy: admin.id,
    });
    const second = await publishNotificationEvent(db, {
      tenantId: tenant.id,
      eventCode: 'POLICY_ISSUED',
      resourceType: 'POLICY',
      resourceId: policyId,
      idempotencyKey: key,
      context: ctx,
    });

    console.log('[smoke] first', first);
    console.log('[smoke] second skipped=', second.skipped, 'sameId=', second.notificationId === first.notificationId);

    const config = loadNotificationRetryConfig(process.env);
    const providers = createDefaultProviders();
    let processed = 0;
    for (let i = 0; i < 5; i++) {
      const claimed = await claimNotificationDeliveries(db, {
        workerId: 'smoke-worker',
        config: { ...config, pollBatchSize: 10 },
      });
      if (!claimed.length) break;
      for (const d of claimed) {
        await processNotificationDelivery(db, { delivery: d, providers });
        processed += 1;
        console.log('[smoke] sent', d.channel, d.id);
      }
    }
    console.log('[smoke] processed deliveries=', processed);
    console.log('[smoke] OK');
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
