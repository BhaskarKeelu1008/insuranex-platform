export type EnvValidationIssue = {
  key: string;
  message: string;
};

export type EnvValidationResult = {
  ok: boolean;
  issues: EnvValidationIssue[];
};

export type EnvRole = 'api' | 'worker';

/**
 * Fail-fast production configuration checks.
 * Never returns secret values in issue messages.
 */
export function validateProductionEnv(
  env: NodeJS.ProcessEnv = process.env,
  options: { role?: EnvRole } = {},
): EnvValidationResult {
  const issues: EnvValidationIssue[] = [];
  const nodeEnv = (env.NODE_ENV ?? 'development').toLowerCase();
  const isProd = nodeEnv === 'production' || nodeEnv === 'uat';
  const role = options.role ?? 'api';

  const requireNonEmpty = (key: string) => {
    const value = env[key];
    if (!value || !String(value).trim()) {
      issues.push({ key, message: `${key} is required` });
    }
  };

  requireNonEmpty('DATABASE_URL');

  if (role === 'api') {
    requireNonEmpty('JWT_SECRET');
  }

  if (isProd) {
    requireNonEmpty('REDIS_URL');
    if (role === 'api') {
      requireNonEmpty('CORS_ORIGINS');
      if ((env.CORS_ORIGINS ?? '').trim() === '*') {
        issues.push({
          key: 'CORS_ORIGINS',
          message: 'CORS_ORIGINS=* is forbidden in production/uat',
        });
      }
      const jwt = env.JWT_SECRET ?? '';
      if (jwt && jwt.length < 32) {
        issues.push({ key: 'JWT_SECRET', message: 'JWT_SECRET must be at least 32 characters' });
      }
      if (jwt && /change-me|dev-only/i.test(jwt) && jwt.length < 48) {
        issues.push({
          key: 'JWT_SECRET',
          message: 'JWT_SECRET appears to be a weak development placeholder',
        });
      }
    }
    const renderer = (env.DOCUMENT_PDF_RENDERER ?? 'puppeteer').toLowerCase();
    if (renderer !== 'puppeteer' && renderer !== 'html') {
      issues.push({
        key: 'DOCUMENT_PDF_RENDERER',
        message: 'DOCUMENT_PDF_RENDERER must be puppeteer or html',
      });
    }
    const storage = (env.DOCUMENT_STORAGE_PROVIDER ?? 'local').toLowerCase();
    if (storage === 's3') {
      for (const key of ['S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY'] as const) {
        requireNonEmpty(key);
      }
    }
  }

  return { ok: issues.length === 0, issues };
}

export function assertProductionEnv(
  env: NodeJS.ProcessEnv = process.env,
  options: { role?: EnvRole } = {},
): void {
  const result = validateProductionEnv(env, options);
  if (result.ok) return;
  const summary = result.issues.map((i) => `${i.key}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${summary}`);
}
