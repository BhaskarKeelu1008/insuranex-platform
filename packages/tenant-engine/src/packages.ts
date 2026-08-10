/**
 * Configuration package — export/import foundation.
 * NEVER include users, passwords, tokens, PII, policies, claims, payments, journals.
 */

export const CONFIG_PACKAGE_SCHEMA_VERSION = 'insuranex.config.v1';

export type ConfigurationPackagePayload = {
  schemaVersion: typeof CONFIG_PACKAGE_SCHEMA_VERSION;
  sourceTenantCode?: string;
  exportedAt: string;
  /** Configuration-only references / snapshots */
  experience?: {
    defaultLocale?: string;
    timezone?: string;
    currency?: Record<string, unknown>;
    theme?: Record<string, unknown>;
  };
  lobs?: Array<{ code: string; name: string }>;
  products?: Array<{ code: string; name: string; lobCode?: string }>;
  workflows?: Array<{
    code: string;
    name: string;
    resourceType?: string;
    description?: string;
    /** Immutable published graph snapshot (states/transitions) — no runtime data. */
    publishedGraph?: Record<string, unknown>;
    checksum?: string;
  }>;
  documentTypes?: Array<{
    code: string;
    name: string;
    description?: string;
    sourceTypes?: string[];
  }>;
  documentTemplates?: Array<{
    code: string;
    name: string;
    documentTypeCode?: string;
    publishedVersion?: {
      bodyHtml: string;
      headerHtml?: string | null;
      footerHtml?: string | null;
      css: string;
      locale?: string;
    };
  }>;
  notificationDefinitions?: Array<{
    code: string;
    eventCode: string;
    name: string;
    channels?: string[];
    /** Published definition-version config snapshot (channels/recipients/templateCode/routeKey). */
    config?: Record<string, unknown>;
  }>;
  /** Explicit denylist markers for validators */
  _forbidden?: never;
};

/**
 * Denylist of field names that must never appear in a configuration package,
 * at ANY nesting depth (top-level or nested inside arrays/objects). This protects
 * against accidental inclusion of transactional data, PII, or secrets when the
 * export payload evolves.
 */
export const FORBIDDEN_TOP_LEVEL = new Set([
  'users',
  'passwords',
  'passwordHashes',
  'passwordHash',
  'password',
  'tokens',
  'accessTokens',
  'secrets',
  'customers',
  'customerPii',
  'policies',
  'policyVersions',
  'claims',
  'payments',
  'quotes',
  'quoteVersions',
  'settlements',
  'commissionTransactions',
  'reinsuranceTransactions',
  'financialEvents',
  'financial_events',
  'journals',
  'journalLines',
  'auditLogs',
  'invitations',
]);

/**
 * Recursively scans a payload for forbidden field names at any nesting depth.
 * Top-level-only scanning would be insufficient once nested snapshots (e.g.
 * workflow graphs, document bodies) are included in the package.
 */
export function findForbiddenKeys(payload: unknown, path = ''): string[] {
  const errors: string[] = [];
  if (!payload || typeof payload !== 'object') return errors;
  if (Array.isArray(payload)) {
    payload.forEach((item, idx) => errors.push(...findForbiddenKeys(item, `${path}[${idx}]`)));
    return errors;
  }
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    const currentPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_TOP_LEVEL.has(key)) {
      errors.push(`FORBIDDEN_FIELD:${currentPath}`);
    }
    errors.push(...findForbiddenKeys(value, currentPath));
  }
  return errors;
}

/** Throws-free safety check usable outside the full validator (e.g. pre-TX guard). */
export function assertConfigurationPackageSafe(payload: unknown): {
  safe: boolean;
  errors: string[];
} {
  const errors = findForbiddenKeys(payload);
  return { safe: errors.length === 0, errors };
}

export function validateConfigurationPackage(payload: unknown): {
  valid: boolean;
  errors: string[];
  package?: ConfigurationPackagePayload;
} {
  const errors: string[] = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['PACKAGE_INVALID'] };
  }
  const obj = payload as Record<string, unknown>;
  const safety = assertConfigurationPackageSafe(obj);
  if (!safety.safe) {
    errors.push(...safety.errors);
  }
  if (obj.schemaVersion !== CONFIG_PACKAGE_SCHEMA_VERSION) {
    errors.push('UNSUPPORTED_SCHEMA_VERSION');
  }
  if (errors.length) return { valid: false, errors };
  return { valid: true, errors: [], package: obj as ConfigurationPackagePayload };
}

export function buildEmptyConfigurationPackage(
  sourceTenantCode?: string,
): ConfigurationPackagePayload {
  return {
    schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
    sourceTenantCode,
    exportedAt: new Date().toISOString(),
  };
}
