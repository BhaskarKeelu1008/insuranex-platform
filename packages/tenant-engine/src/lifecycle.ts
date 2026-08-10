/** Tenant lifecycle — extends Phase 2 statuses. */
export const TENANT_STATUSES = [
  'PROVISIONING',
  'ACTIVE',
  'SUSPENDED',
  'INACTIVE',
  'DEACTIVATED',
] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export function canTenantLogin(status: string): boolean {
  // PROVISIONING: allow admins to complete onboarding
  // ACTIVE: normal business
  return status === 'ACTIVE' || status === 'PROVISIONING';
}

export function canTenantTransact(status: string): boolean {
  return status === 'ACTIVE';
}

export function canTransitionTenantStatus(from: string, to: string): boolean {
  const allowed: Record<string, string[]> = {
    PROVISIONING: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'INACTIVE'],
    ACTIVE: ['SUSPENDED', 'DEACTIVATED', 'INACTIVE'],
    SUSPENDED: ['ACTIVE', 'DEACTIVATED', 'INACTIVE'],
    INACTIVE: ['ACTIVE', 'PROVISIONING'],
    DEACTIVATED: [],
  };
  return (allowed[from] ?? []).includes(to);
}

export function normalizeTenantCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export function assertValidTenantCode(code: string): void {
  const normalized = normalizeTenantCode(code);
  if (!normalized || normalized.length < 2) {
    throw new Error('TENANT_CODE_INVALID');
  }
  if (!/^[a-z][a-z0-9_-]*$/.test(normalized)) {
    throw new Error('TENANT_CODE_INVALID');
  }
  if (normalized !== code.trim().toLowerCase() && normalized !== code) {
    // caller should persist normalized form
  }
}
