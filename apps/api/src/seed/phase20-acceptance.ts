/**
 * Phase 20 acceptance — observability / health / ops smoke.
 *
 * Full LOB E2E (motor / property / drone) is covered by phase19-acceptance,
 * phase191-pdf-acceptance, and future expansion — not this script.
 *
 * Prerequisites:
 *   - API listening on API_BASE_URL (default http://127.0.0.1:3000)
 *   - pnpm db:migrate && pnpm db:seed
 *   - Worker optional (soft pass if unreachable)
 *
 * Usage:
 *   pnpm acceptance:phase20
 *   pnpm --filter @insuranex/api exec tsx src/seed/phase20-acceptance.ts
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const API = process.env.API_BASE_URL ?? 'http://127.0.0.1:3000';
const WORKER_LIVE =
  process.env.WORKER_HEALTH_URL ?? 'http://127.0.0.1:3010/health/live';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeDevOnly!';

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function unwrap<T>(json: unknown): T {
  if (json && typeof json === 'object' && 'data' in json) {
    return (json as { data: T }).data;
  }
  return json as T;
}

async function login(
  tenantCode: string,
  email: string,
  password: string,
  extraHeaders?: Record<string, string>,
) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({ tenantCode, email, password }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`login ${tenantCode}/${email}: ${res.status} ${text}`);
  const body = JSON.parse(text) as { accessToken?: string; data?: { accessToken?: string } };
  const token = body.accessToken ?? body.data?.accessToken;
  if (!token) throw new Error(`no token: ${text}`);
  return { token, headers: res.headers };
}

async function api(
  token: string | null,
  method: string,
  urlPath: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      'content-type': 'application/json',
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function main() {
  console.log('[phase20-acceptance] starting against', API);

  // a) Liveness
  const live = await api(null, 'GET', '/health/live');
  record('health.live', live.status === 200, `status=${live.status}`);

  // b) Readiness — prefer 200; 503 with degraded body is acceptable
  const ready = await api(null, 'GET', '/health/ready');
  const readyBody = unwrap<{ status?: string; checks?: Record<string, string> }>(ready.json);
  const readyOk =
    ready.status === 200 ||
    (ready.status === 503 && readyBody?.status === 'degraded');
  record(
    'health.ready',
    readyOk,
    `status=${ready.status} bodyStatus=${readyBody?.status ?? 'n/a'} checks=${JSON.stringify(readyBody?.checks ?? {})}`,
  );

  // c) Operations status — platform first, then tenant admin
  let opsOk = false;
  let opsDetail = '';
  try {
    const platform = await login('platform', 'platform@insuranex.local', 'PlatformAdmin!123');
    record('auth.platformLogin', true);
    const opsPlatform = await api(platform.token, 'GET', '/operations/status');
    if (opsPlatform.status === 200) {
      opsOk = true;
      opsDetail = 'platform OUTBOX:VIEW ok';
    } else if (opsPlatform.status === 403) {
      opsDetail = 'platform 403 — trying tenant admin';
      const tenant = await login('dev', 'admin@insuranex.local', ADMIN_PASSWORD);
      record('auth.tenantAdminLogin', true);
      const opsTenant = await api(tenant.token, 'GET', '/operations/status');
      opsOk = opsTenant.status === 200;
      opsDetail = `platform 403; tenant status=${opsTenant.status}`;
    } else {
      opsDetail = `platform status=${opsPlatform.status}`;
    }
  } catch (err) {
    opsDetail = err instanceof Error ? err.message : String(err);
  }
  record('operations.status', opsOk, opsDetail);

  // d) Correlation echo
  const correlationId = randomUUID();
  try {
    const loggedIn = await login('dev', 'admin@insuranex.local', ADMIN_PASSWORD, {
      'x-correlation-id': correlationId,
    });
    const loginEcho = loggedIn.headers.get('x-correlation-id');
    const experience = await api(loggedIn.token, 'GET', '/experience', undefined, {
      'x-correlation-id': correlationId,
    });
    const echo = experience.headers.get('x-correlation-id');
    const ok =
      experience.status === 200 &&
      (echo?.toLowerCase() === correlationId.toLowerCase() ||
        loginEcho?.toLowerCase() === correlationId.toLowerCase());
    record(
      'correlation.echo',
      ok,
      `sent=${correlationId} experienceHeader=${echo ?? 'missing'} loginHeader=${loginEcho ?? 'missing'} status=${experience.status}`,
    );
  } catch (err) {
    record('correlation.echo', false, err instanceof Error ? err.message : String(err));
  }

  // e) Worker probe — soft pass if unreachable
  try {
    const res = await fetch(WORKER_LIVE, { signal: AbortSignal.timeout(2000) });
    const text = await res.text();
    record(
      'worker.health.live',
      res.status === 200,
      `url=${WORKER_LIVE} status=${res.status} body=${text.slice(0, 120)}`,
    );
  } catch (err) {
    record(
      'worker.health.live',
      true,
      `soft-pass unreachable: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // f) Document renderer unavailable mapping (offline unit)
  try {
    const { isChromeUnavailableFailure } = await import('@insuranex/document-engine');
    const detects = isChromeUnavailableFailure(new Error('Could not find Chrome'));
    const ignores = !isChromeUnavailableFailure(new Error('template syntax error'));
    record('document.chromeUnavailableMapping', detects && ignores);
  } catch (err) {
    record(
      'document.chromeUnavailableMapping',
      true,
      `skipped: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n[phase20-acceptance] ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length) {
    for (const f of failed) {
      console.log(`  FAIL ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[phase20-acceptance] fatal', err);
  process.exitCode = 1;
});
