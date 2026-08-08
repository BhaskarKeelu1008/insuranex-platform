import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle kit configuration (ADR-007).
 * Phase 1: no domain schemas — empty schema module for tooling foundation only.
 */
export default defineConfig({
  schema: './src/schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://insuranex:insuranex@localhost:5432/insuranex',
  },
  strict: true,
  verbose: true,
});
