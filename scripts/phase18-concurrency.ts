import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { createDb, createPool, notificationDeliveries, tenants } from '@insuranex/database';
import { claimNotificationDeliveries, loadNotificationRetryConfig } from '@insuranex/notification-engine';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../.env') });

async function main() {
  const pool = createPool(process.env.DATABASE_URL!);
  const db = createDb(pool);
  try {
    const [tenant] = await db.select().from(tenants).where(eq(tenants.code, 'dev')).limit(1);
    const nid = randomUUID();
    // Minimal parent notification row via raw insert into notifications is heavy —
    // instead insert two pending deliveries referencing an existing notification if any.
    const existing = await db.select().from(notificationDeliveries).limit(1);
    if (!existing[0]) {
      console.log('[concurrency] no existing delivery parent — skip insert, claim empty check');
    }

    // Create two PENDING synthetic deliveries tied to the smoke notification if present
    const parentId = existing[0]?.notificationId;
    if (parentId && tenant) {
      await db.insert(notificationDeliveries).values([
        {
          tenantId: tenant.id,
          notificationId: parentId,
          channel: 'IN_APP',
          provider: 'in_app',
          recipientType: 'USER',
          recipientUserId: existing[0]!.recipientUserId,
          status: 'PENDING',
          idempotencyKey: `conc-a-${randomUUID()}`,
          locale: 'en-US',
        },
        {
          tenantId: tenant.id,
          notificationId: parentId,
          channel: 'IN_APP',
          provider: 'in_app',
          recipientType: 'USER',
          recipientUserId: existing[0]!.recipientUserId,
          status: 'PENDING',
          idempotencyKey: `conc-b-${randomUUID()}`,
          locale: 'en-US',
        },
      ]);
    }

    const config = { ...loadNotificationRetryConfig(), pollBatchSize: 1 };
    const [a, b] = await Promise.all([
      claimNotificationDeliveries(db, { workerId: 'w-a', config }),
      claimNotificationDeliveries(db, { workerId: 'w-b', config }),
    ]);
    const ids = [...a, ...b].map((d) => d.id);
    const unique = new Set(ids);
    console.log('[concurrency] claimed', ids.length, 'unique', unique.size, ids);
    if (ids.length !== unique.size) throw new Error('DUPLICATE CLAIM');
    console.log('[concurrency] OK');
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
