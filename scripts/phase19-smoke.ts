/**
 * Phase 19 smoke — tenant lifecycle, readiness gate, isolation, package validation.
 * Run after: pnpm db:migrate && pnpm db:seed
 *
 * Usage: pnpm --filter @insuranex/api exec tsx src/../scripts won't work — use repo scripts.
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import {
  CONFIG_PACKAGE_SCHEMA_VERSION,
  canTransitionTenantStatus,
  validateConfigurationPackage,
} from '@insuranex/tenant-engine';

loadEnv({ path: path.resolve(__dirname, '../.env') });

const API = process.env.API_BASE_URL ?? 'http://127.0.0.1:3000';

async function login(tenantCode: string, email: string, password: string) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tenantCode, email, password }),
  });
  if (!res.ok) throw new Error(`login failed ${tenantCode}: ${res.status}`);
  const body = (await res.json()) as { accessToken: string };
  return body.accessToken;
}

async function api(token: string, method: string, urlPath: string, body?: unknown) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(method === 'POST' ? { 'idempotency-key': `p19-${Date.now()}-${Math.random()}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function main() {
  console.log('[phase19-smoke] package validation');
  const bad = validateConfigurationPackage({
    schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
    users: [],
  });
  if (bad.valid) throw new Error('expected forbidden users rejection');

  console.log('[phase19-smoke] lifecycle helpers');
  if (!canTransitionTenantStatus('PROVISIONING', 'ACTIVE')) throw new Error('transition');

  let platformToken: string;
  try {
    platformToken = await login('platform', 'platform@insuranex.local', 'PlatformAdmin!123');
  } catch (e) {
    console.warn('[phase19-smoke] API not reachable or platform seed missing — unit checks only', e);
    return;
  }

  const dash = await api(platformToken, 'GET', '/platform/tenants/dashboard');
  console.log('[phase19-smoke] dashboard', dash.status, dash.json);

  const code = `tc${Date.now().toString(36).slice(-6)}`;
  const created = await api(platformToken, 'POST', '/tenants', {
    code,
    name: `Tenant ${code}`,
    displayName: `Demo ${code}`,
    defaultLocale: 'en-US',
    timezone: 'UTC',
    currencyCode: 'USD',
    templateCode: 'STANDARD_INSURANCE_TENANT',
    admin: {
      email: `admin@${code}.local`,
      password: 'TenantAdmin!123',
      firstName: 'Tenant',
      lastName: 'Admin',
    },
  });
  console.log('[phase19-smoke] create', created.status);
  if (created.status >= 400) throw new Error(JSON.stringify(created.json));
  const tenantId = (created.json as { tenant: { id: string } }).tenant.id;

  const activateFail = await api(platformToken, 'POST', `/tenants/${tenantId}/activate`);
  console.log('[phase19-smoke] activate incomplete', activateFail.status);
  if (activateFail.status !== 409) {
    throw new Error(`expected activation gate 409, got ${activateFail.status}`);
  }

  const tenantA = await api(platformToken, 'GET', '/tenants?pageSize=50');
  const items = (tenantA.json as { items: Array<{ id: string; code: string }> }).items ?? [];
  const other = items.find((t) => t.code === 'devb');
  if (other) {
    const tenantToken = await login(code, `admin@${code}.local`, 'TenantAdmin!123');
    const leak = await api(tenantToken, 'GET', `/tenants/${other.id}/onboarding`);
    console.log('[phase19-smoke] isolation', leak.status);
    if (leak.status !== 403 && leak.status !== 404) {
      throw new Error(`expected isolation deny, got ${leak.status}`);
    }
  }

  console.log('[phase19-smoke] OK');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
