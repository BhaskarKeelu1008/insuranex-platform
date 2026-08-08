export type AuthzDecision = 'ALLOW' | 'DENY';

export type AuthzSubject = {
  userId: string;
  tenantId: string;
  /** Permission codes like USER:VIEW */
  permissions: readonly string[];
};

export type AuthzContext = {
  resourceId?: string;
  /** Reserved for future ABAC / data-scope evaluation */
  scope?: string;
  attributes?: Record<string, unknown>;
};

export type AuthzResult = {
  decision: AuthzDecision;
  permission: string;
  reasons: string[];
};

export function permissionCode(resource: string, action: string): string {
  return `${resource.toUpperCase()}:${action.toUpperCase()}`;
}

/**
 * Deterministic permission check. No role-name branching.
 * Future: evaluate scope + ABAC conditions from AuthzContext / permission metadata.
 */
export function can(
  subject: AuthzSubject,
  resource: string,
  action: string,
  _context?: AuthzContext,
): AuthzResult {
  const permission = permissionCode(resource, action);
  const allowed = subject.permissions.includes(permission);

  return {
    decision: allowed ? 'ALLOW' : 'DENY',
    permission,
    reasons: allowed
      ? [`Subject holds permission ${permission}`]
      : [`Subject lacks permission ${permission}`],
  };
}

export function hasPermission(subject: AuthzSubject, code: string): boolean {
  return subject.permissions.includes(code);
}

/** Combine permissions from multiple roles (union). */
export function unionPermissions(...sets: readonly (readonly string[])[]): string[] {
  return [...new Set(sets.flat())];
}
