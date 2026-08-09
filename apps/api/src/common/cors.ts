/**
 * CORS allowlist from environment (Phase 15).
 * CORS_ORIGINS=comma-separated origins. Empty/unset in development → localhost defaults.
 * Production/UAT must set explicit origins — never reflect arbitrary Origin.
 */
export function resolveCorsOrigins(env: NodeJS.ProcessEnv = process.env): string[] | boolean {
  const raw = env.CORS_ORIGINS?.trim();
  const nodeEnv = env.NODE_ENV ?? 'development';

  if (raw === '*') {
    // Explicit opt-in only for local debugging — still discouraged.
    if (nodeEnv === 'production') {
      throw new Error('CORS_ORIGINS=* is not allowed when NODE_ENV=production');
    }
    return true;
  }

  if (raw) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (nodeEnv === 'production' || nodeEnv === 'uat') {
    return [];
  }

  // Local development defaults
  return [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
    'http://127.0.0.1:5175',
  ];
}
