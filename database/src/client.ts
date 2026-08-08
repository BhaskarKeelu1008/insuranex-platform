import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from './schema';

const { Pool } = pg;

export type Database = ReturnType<typeof createDb>;

export function createPool(connectionString: string): pg.Pool {
  return new Pool({ connectionString, connectionTimeoutMillis: 1500, idleTimeoutMillis: 1000 });
}

export function createDb(pool: pg.Pool) {
  return drizzle(pool, { schema });
}

export async function checkDatabaseConnectivity(connectionString: string): Promise<boolean> {
  const pool = createPool(connectionString);
  try {
    const result = await Promise.race([
      (async () => {
        const client = await pool.connect();
        try {
          await client.query('select 1');
          return true;
        } finally {
          client.release();
        }
      })(),
      new Promise<boolean>((resolve) => {
        setTimeout(() => resolve(false), 2000);
      }),
    ]);
    return result;
  } catch {
    return false;
  } finally {
    await pool.end().catch(() => undefined);
  }
}

export { schema };
