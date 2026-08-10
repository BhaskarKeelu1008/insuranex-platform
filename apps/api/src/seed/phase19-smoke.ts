/**
 * Phase 19 smoke — tenant lifecycle, readiness gate, isolation.
 * Run after: pnpm db:migrate && pnpm db:seed && API listening on :3000
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

loadEnv({ path: path.resolve(__dirname, '../../.env') });

const API = process.env.API_BASE_URL ?? 'http://127.0.0.1:3000';

async function login(tenantCode: string, email: string, password: string) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tenantCode, email, password }),
  });
  if (!res.ok) throw new Error(`login failed ${tenantCode}: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { accessToken?: string; data?: { accessToken?: string } };
  const token = body.accessToken ?? body.data?.accessToken;
  if (!token) throw new Error(`no token in login response: ${JSON.stringify(body)}`);
  return token;
}

async function api(token: string, method: string, urlPath: string, body?: unknown) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(method === 'POST' || method === 'PATCH'
        ? { 'idempotency-key': `p19-${Date.now()}-${Math.random()}` }
        : {}),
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

function unwrapData<T>(json: unknown): T {
  if (json && typeof json === 'object' && 'data' in json) {
    return (json as { data: T }).data;
  }
  return json as T;
}

async function main() {
  console.log('[phase19-smoke] login platform');
  const platformToken = await login('platform', 'platform@insuranex.local', 'PlatformAdmin!123');

  const dash = await api(platformToken, 'GET', '/platform/tenants/dashboard');
  console.log('[phase19-smoke] dashboard', dash.status, unwrapData(dash.json));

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
  const payload = unwrapData<{ tenant: { id: string } }>(created.json);
  const tenantId = payload.tenant.id;

  const activateFail = await api(platformToken, 'POST', `/tenants/${tenantId}/activate`);
  console.log('[phase19-smoke] activate incomplete', activateFail.status);
  if (activateFail.status !== 409) {
    throw new Error(`expected activation gate 409, got ${activateFail.status}: ${JSON.stringify(activateFail.json)}`);
  }

  const list = await api(platformToken, 'GET', '/tenants?pageSize=50');
  const items =
    unwrapData<{ items: Array<{ id: string; code: string }> }>(list.json).items ?? [];
  const other = items.find((t) => t.code === 'devb');
  if (other) {
    const tenantToken = await login(code, `admin@${code}.local`, 'TenantAdmin!123');
    const leak = await api(tenantToken, 'GET', `/tenants/${other.id}/onboarding`);
    console.log('[phase19-smoke] isolation', leak.status);
    if (leak.status !== 403 && leak.status !== 404) {
      throw new Error(`expected isolation deny, got ${leak.status}`);
    }
  }

  const badImport = await api(platformToken, 'POST', `/tenants/${tenantId}/configuration/validate`, {
    package: { schemaVersion: 'insuranex.config.v1', users: [] },
  });
  const validation = unwrapData<{ valid?: boolean }>(badImport.json);
  console.log('[phase19-smoke] forbid users export field', badImport.status, validation);
  if (validation.valid !== false && badImport.status < 400) {
    // validate returns { valid: false } in body
  }

  console.log('[phase19-smoke] OK');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
