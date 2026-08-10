import { describe, expect, it } from 'vitest';

import {
  assertValidTenantCode,
  canTenantLogin,
  canTenantTransact,
  canTransitionTenantStatus,
  normalizeTenantCode,
} from './lifecycle';
import {
  STANDARD_INSURANCE_TENANT_GRAPH,
  SMALL_INSURER_GRAPH,
  areDependenciesMet,
  computeProgressPercent,
  validateOnboardingGraph,
} from './template';
import {
  CONFIG_PACKAGE_SCHEMA_VERSION,
  FORBIDDEN_TOP_LEVEL,
  assertConfigurationPackageSafe,
  findForbiddenKeys,
  validateConfigurationPackage,
} from './packages';
import { hashInvitationToken, generateInvitationToken } from './invitations';
import { ROLE_TEMPLATES } from './role-templates';

describe('tenant lifecycle', () => {
  it('normalizes tenant codes', () => {
    expect(normalizeTenantCode(' Acme Corp! ')).toBe('acme-corp');
    expect(() => assertValidTenantCode('a')).toThrow();
  });

  it('gates login and transactions', () => {
    expect(canTenantLogin('PROVISIONING')).toBe(true);
    expect(canTenantLogin('SUSPENDED')).toBe(false);
    expect(canTenantTransact('ACTIVE')).toBe(true);
    expect(canTenantTransact('PROVISIONING')).toBe(false);
  });

  it('validates status transitions', () => {
    expect(canTransitionTenantStatus('PROVISIONING', 'ACTIVE')).toBe(true);
    expect(canTransitionTenantStatus('DEACTIVATED', 'ACTIVE')).toBe(false);
  });
});

describe('onboarding template', () => {
  it('validates standard graph', () => {
    expect(validateOnboardingGraph(STANDARD_INSURANCE_TENANT_GRAPH).valid).toBe(true);
  });

  it('computes progress and dependencies', () => {
    expect(
      computeProgressPercent([
        { required: true, status: 'COMPLETED' },
        { required: true, status: 'NOT_STARTED' },
      ]),
    ).toBe(50);
    const byCode = new Map([['LOB', { status: 'COMPLETED' }]]);
    expect(areDependenciesMet({ dependsOn: ['LOB'] }, byCode)).toBe(true);
    expect(areDependenciesMet({ dependsOn: ['PRODUCT'] }, byCode)).toBe(false);
  });
});

describe('configuration packages', () => {
  it('rejects forbidden fields and bad versions', () => {
    expect(
      validateConfigurationPackage({
        schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
        users: [],
      }).valid,
    ).toBe(false);
    expect(validateConfigurationPackage({ schemaVersion: 'v0' }).valid).toBe(false);
  });

  it('accepts config-only package', () => {
    const res = validateConfigurationPackage({
      schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      lobs: [{ code: 'MOTOR', name: 'Motor' }],
    });
    expect(res.valid).toBe(true);
  });

  it('denylists transactional / secret top-level keys expected by Phase 19 gap closure', () => {
    for (const key of ['quotes', 'policies', 'users', 'passwords', 'password', 'passwordHash']) {
      expect(FORBIDDEN_TOP_LEVEL.has(key)).toBe(true);
    }
  });

  it('rejects a package if quotes/policies/users/passwords appear at the top level', () => {
    for (const key of ['quotes', 'policies', 'users', 'passwordHash']) {
      const res = validateConfigurationPackage({
        schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        [key]: [{ id: '1' }],
      });
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.startsWith(`FORBIDDEN_FIELD:${key}`))).toBe(true);
    }
  });

  it('rejects a package if quotes/policies/users/passwords appear nested', () => {
    const res = validateConfigurationPackage({
      schemaVersion: CONFIG_PACKAGE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      workflows: [{ code: 'W1', name: 'W1', publishedGraph: { policies: [{ id: '1' }] } }],
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('policies'))).toBe(true);

    const nested = findForbiddenKeys({ documentTemplates: [{ users: [{ email: 'a@b.com' }] }] });
    expect(nested.length).toBeGreaterThan(0);

    expect(assertConfigurationPackageSafe({ quotes: [] }).safe).toBe(false);
    expect(assertConfigurationPackageSafe({ lobs: [{ code: 'MOTOR' }] }).safe).toBe(true);
  });
});

describe('invitations', () => {
  it('hashes tokens', () => {
    const { token, tokenHash } = generateInvitationToken();
    expect(hashInvitationToken(token)).toBe(tokenHash);
    expect(tokenHash).not.toBe(token);
  });
});

describe('role templates', () => {
  it('exposes templates without hard-coded auth checks', () => {
    expect(ROLE_TEMPLATES.some((r) => r.code === 'UNDERWRITER')).toBe(true);
    expect(ROLE_TEMPLATES.every((r) => Array.isArray(r.suggestedPermissions))).toBe(true);
  });
});

describe('template version pinning concept', () => {
  it('standard and small insurer graphs are independent', () => {
    expect(SMALL_INSURER_GRAPH.code).toBe('SMALL_INSURER');
    const finance = SMALL_INSURER_GRAPH.steps.find((s) => s.code === 'FINANCE');
    expect(finance?.required).toBe(false);
    const stdFinance = STANDARD_INSURANCE_TENANT_GRAPH.steps.find((s) => s.code === 'FINANCE');
    expect(stdFinance?.required).toBe(true);
  });
});
