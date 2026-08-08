/**
 * Applies Drizzle SQL migrations from ./migrations.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { config as loadEnv } from 'dotenv';
import pg from 'pg';

loadEnv({ path: path.resolve(__dirname, '../../.env') });
loadEnv({ path: path.resolve(__dirname, '../../../.env') });

const { Pool } = pg;

async function main(): Promise<void> {
  const connectionString =
    process.env.DATABASE_URL ?? 'postgresql://insuranex:insuranex@localhost:5432/insuranex';

  const migrationsFolder = path.join(__dirname, '..', 'migrations');

  if (!fs.existsSync(migrationsFolder)) {
    console.log('[database] No migrations folder found.');
    return;
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool);

  try {
    await migrate(db, { migrationsFolder });
    console.log('[database] Migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('[database] Migration failed:', error);
  process.exitCode = 1;
});
