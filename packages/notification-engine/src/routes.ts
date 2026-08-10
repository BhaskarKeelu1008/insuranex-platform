/**
 * Safe internal route map — notifications never carry arbitrary URLs.
 */
export const NOTIFICATION_ROUTE_MAP: Record<
  string,
  (params: Record<string, string>) => string
> = {
  'quote.detail': (p) => `/quotes/${p.resourceId ?? p.quoteId ?? ''}`,
  'policy.detail': (p) => `/policies/${p.resourceId ?? p.policyId ?? ''}`,
  'claim.detail': (p) => `/claims/${p.resourceId ?? p.claimId ?? ''}`,
  'workflow.task': (_p) => `/workflows/tasks`,
  'workflow.instance': (p) => `/workflows/instances/${p.resourceId ?? p.instanceId ?? ''}`,
  'document.detail': (_p) => `/documents/generated`,
  'notification.center': () => `/notifications/center`,
};

export function resolveSafeNotificationRoute(
  routeKey: string | null | undefined,
  params: Record<string, string> = {},
): string | null {
  if (!routeKey) return null;
  const builder = NOTIFICATION_ROUTE_MAP[routeKey];
  if (!builder) return null;
  const path = builder(params);
  // Disallow anything that looks like an open redirect / protocol
  if (!path.startsWith('/') || path.startsWith('//') || /[:\\]/.test(path.replace(/^\//, ''))) {
    return null;
  }
  return path;
}
