/**
 * Phase 1 worker bootstrap.
 * Queue consumers, document jobs, and AI workloads arrive in later phases.
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

loadEnv({ path: path.resolve(__dirname, '../../../.env') });

function main(): void {
  const env = process.env.NODE_ENV ?? 'development';
  console.log(`[worker] InsuraNex worker bootstrap started (${env})`);
  console.log('[worker] No job processors registered yet (Phase 1).');

  const shutdown = (): void => {
    console.log('[worker] shutting down');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Keep process alive for local `dev` / container readiness in later phases.
  setInterval(() => {
    // heartbeat placeholder — no business work
  }, 60_000).unref();
}

main();
