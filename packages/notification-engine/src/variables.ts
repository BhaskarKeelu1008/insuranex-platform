/**
 * Allowlisted notification template variables.
 * Safe {{dotted.path}} only — no arbitrary JS/SQL.
 */
export type NotificationVariableType =
  | 'STRING'
  | 'MONEY'
  | 'DATE'
  | 'DATETIME'
  | 'NUMBER'
  | 'BOOLEAN';

export type NotificationVariableDefinition = {
  key: string;
  label: string;
  type: NotificationVariableType;
  group: string;
};

export const NOTIFICATION_VARIABLE_REGISTRY: NotificationVariableDefinition[] = [
  { key: 'tenant.name', label: 'Tenant name', type: 'STRING', group: 'Tenant' },
  { key: 'tenant.code', label: 'Tenant code', type: 'STRING', group: 'Tenant' },
  { key: 'brand.companyName', label: 'Company name', type: 'STRING', group: 'Brand' },
  { key: 'brand.logoUrl', label: 'Logo URL', type: 'STRING', group: 'Brand' },
  { key: 'brand.primaryColor', label: 'Primary color', type: 'STRING', group: 'Brand' },
  { key: 'brand.secondaryColor', label: 'Secondary color', type: 'STRING', group: 'Brand' },
  { key: 'brand.footer', label: 'Footer', type: 'STRING', group: 'Brand' },
  { key: 'brand.supportContact', label: 'Support contact', type: 'STRING', group: 'Brand' },
  { key: 'brand.legalText', label: 'Legal text', type: 'STRING', group: 'Brand' },
  { key: 'user.firstName', label: 'User first name', type: 'STRING', group: 'User' },
  { key: 'user.lastName', label: 'User last name', type: 'STRING', group: 'User' },
  { key: 'user.email', label: 'User email', type: 'STRING', group: 'User' },
  { key: 'user.displayName', label: 'User display name', type: 'STRING', group: 'User' },
  { key: 'customer.firstName', label: 'Customer first name', type: 'STRING', group: 'Customer' },
  { key: 'customer.lastName', label: 'Customer last name', type: 'STRING', group: 'Customer' },
  { key: 'customer.name', label: 'Customer name', type: 'STRING', group: 'Customer' },
  { key: 'customer.email', label: 'Customer email', type: 'STRING', group: 'Customer' },
  { key: 'producer.name', label: 'Producer name', type: 'STRING', group: 'Producer' },
  { key: 'producer.code', label: 'Producer code', type: 'STRING', group: 'Producer' },
  { key: 'quote.quoteNumber', label: 'Quote number', type: 'STRING', group: 'Quote' },
  { key: 'quote.status', label: 'Quote status', type: 'STRING', group: 'Quote' },
  { key: 'quote.premium', label: 'Quote premium', type: 'MONEY', group: 'Quote' },
  { key: 'quote.currencyCode', label: 'Quote currency', type: 'STRING', group: 'Quote' },
  { key: 'policy.policyNumber', label: 'Policy number', type: 'STRING', group: 'Policy' },
  { key: 'policy.status', label: 'Policy status', type: 'STRING', group: 'Policy' },
  { key: 'policy.premium', label: 'Policy premium', type: 'MONEY', group: 'Policy' },
  { key: 'policy.currencyCode', label: 'Policy currency', type: 'STRING', group: 'Policy' },
  { key: 'policy.startDate', label: 'Policy start', type: 'DATE', group: 'Policy' },
  { key: 'policy.endDate', label: 'Policy end', type: 'DATE', group: 'Policy' },
  { key: 'claim.claimNumber', label: 'Claim number', type: 'STRING', group: 'Claim' },
  { key: 'claim.status', label: 'Claim status', type: 'STRING', group: 'Claim' },
  { key: 'claim.lossDate', label: 'Loss date', type: 'DATE', group: 'Claim' },
  { key: 'workflow.instanceId', label: 'Workflow instance', type: 'STRING', group: 'Workflow' },
  { key: 'workflow.taskId', label: 'Workflow task', type: 'STRING', group: 'Workflow' },
  { key: 'workflow.stateCode', label: 'Workflow state', type: 'STRING', group: 'Workflow' },
  { key: 'workflow.resourceType', label: 'Resource type', type: 'STRING', group: 'Workflow' },
  { key: 'document.documentNumber', label: 'Document number', type: 'STRING', group: 'Document' },
  { key: 'document.typeCode', label: 'Document type', type: 'STRING', group: 'Document' },
  { key: 'document.id', label: 'Document id', type: 'STRING', group: 'Document' },
  { key: 'notification.title', label: 'Notification title', type: 'STRING', group: 'Notification' },
  { key: 'notification.message', label: 'Notification message', type: 'STRING', group: 'Notification' },
  { key: 'notification.eventCode', label: 'Event code', type: 'STRING', group: 'Notification' },
  { key: 'action.label', label: 'Action label', type: 'STRING', group: 'Action' },
  { key: 'action.routeKey', label: 'Action route key', type: 'STRING', group: 'Action' },
];

const KEYS = new Set(NOTIFICATION_VARIABLE_REGISTRY.map((v) => v.key));

export function isAllowedNotificationVariable(key: string): boolean {
  return KEYS.has(key);
}

export function extractNotificationVariables(text: string): string[] {
  const found = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) found.add(m[1]);
  }
  return [...found];
}
