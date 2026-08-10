/** Safe Studio route map for onboarding next-actions. */
export const ONBOARDING_ROUTE_MAP: Record<string, string> = {
  'tenant.profile': '/platform/tenants/:tenantId?tab=profile',
  'tenant.branding': '/experience',
  'tenant.localization': '/experience',
  'tenant.currency': '/experience',
  'tenant.users': '/security/users',
  'tenant.roles': '/security/roles',
  'tenant.readiness': '/platform/tenants/:tenantId/readiness',
  'tenant.activate': '/platform/tenants/:tenantId',
  'insurance.lobs': '/insurance/lobs',
  'insurance.products': '/insurance/products',
  'configuration.fields': '/configuration/fields',
  'configuration.items': '/configuration/items',
  forms: '/forms',
  'workflows.definitions': '/workflows/definitions',
  'documents.templates': '/documents/templates',
  'notifications.definitions': '/notifications/definitions',
  'distribution.channels': '/distribution/channels',
  'reinsurance.programs': '/reinsurance/programs',
  'finance.coa': '/finance/accounts',
};

export function resolveOnboardingSetupPath(
  routeKey: string | null | undefined,
  tenantId: string,
): string | null {
  if (!routeKey) return null;
  const template = ONBOARDING_ROUTE_MAP[routeKey];
  if (!template) return null;
  return template.replace(':tenantId', tenantId);
}
