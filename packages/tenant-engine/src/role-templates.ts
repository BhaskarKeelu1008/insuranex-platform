/**
 * Optional IAM role templates — not hard-coded authorization checks.
 * Permission assignment remains RESOURCE:ACTION.
 */
export type RoleTemplateDef = {
  code: string;
  name: string;
  description: string;
  /** Suggested permission codes (RESOURCE:ACTION). Empty = assign later. */
  suggestedPermissions: string[];
};

export const ROLE_TEMPLATES: RoleTemplateDef[] = [
  {
    code: 'TENANT_ADMIN',
    name: 'Tenant Administrator',
    description: 'Full tenant administration (excludes platform-only actions)',
    suggestedPermissions: [],
  },
  {
    code: 'UNDERWRITER',
    name: 'Underwriter',
    description: 'Quote and policy underwriting',
    suggestedPermissions: ['QUOTE:VIEW', 'QUOTE:CREATE', 'QUOTE:EDIT', 'POLICY:VIEW', 'POLICY:CREATE'],
  },
  {
    code: 'CLAIMS_HANDLER',
    name: 'Claims Handler',
    description: 'FNOL and claim handling',
    suggestedPermissions: ['CLAIM:VIEW', 'CLAIM:CREATE', 'CLAIM:EDIT'],
  },
  {
    code: 'FINANCE_USER',
    name: 'Finance User',
    description: 'Finance and accounting operations',
    suggestedPermissions: ['FINANCE:VIEW', 'FINANCE:REPORT_VIEW'],
  },
  {
    code: 'DISTRIBUTION_MANAGER',
    name: 'Distribution Manager',
    description: 'Channels, producers, commission',
    suggestedPermissions: ['DISTRIBUTION:VIEW', 'COMMISSION:VIEW'],
  },
  {
    code: 'OPERATIONS_USER',
    name: 'Operations User',
    description: 'Day-to-day operations',
    suggestedPermissions: ['QUOTE:VIEW', 'POLICY:VIEW', 'CLAIM:VIEW', 'WORKFLOW:TASK_VIEW'],
  },
];
