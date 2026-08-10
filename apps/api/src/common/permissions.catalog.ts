export const PHASE2_PERMISSIONS = [
  { resource: 'USER', action: 'VIEW', description: 'View users' },
  { resource: 'USER', action: 'CREATE', description: 'Create users' },
  { resource: 'USER', action: 'EDIT', description: 'Edit users' },
  { resource: 'USER', action: 'DELETE', description: 'Delete / suspend users' },
  { resource: 'ROLE', action: 'VIEW', description: 'View roles' },
  { resource: 'ROLE', action: 'CREATE', description: 'Create roles' },
  { resource: 'ROLE', action: 'EDIT', description: 'Edit roles and assign permissions' },
  { resource: 'ROLE', action: 'DELETE', description: 'Deactivate roles' },
  { resource: 'PERMISSION', action: 'VIEW', description: 'View permission catalog' },
  { resource: 'TENANT', action: 'VIEW', description: 'View own tenant' },
  { resource: 'TENANT', action: 'EDIT', description: 'Edit own tenant profile' },
  { resource: 'AUDIT', action: 'VIEW', description: 'View security audit events' },
] as const;

export const PHASE3_PERMISSIONS = [
  { resource: 'CONFIGURATION', action: 'VIEW', description: 'View configuration items and versions' },
  { resource: 'CONFIGURATION', action: 'CREATE', description: 'Create configuration items' },
  { resource: 'CONFIGURATION', action: 'EDIT', description: 'Edit draft configuration' },
  { resource: 'CONFIGURATION', action: 'VALIDATE', description: 'Validate configuration versions' },
  { resource: 'CONFIGURATION', action: 'SUBMIT', description: 'Submit configuration to UAT' },
  { resource: 'CONFIGURATION', action: 'APPROVE', description: 'Approve configuration for publish' },
  { resource: 'CONFIGURATION', action: 'PUBLISH', description: 'Publish configuration versions' },
  { resource: 'CONFIGURATION', action: 'RETIRE', description: 'Retire configuration versions' },
  { resource: 'FIELD', action: 'VIEW', description: 'View field library' },
  { resource: 'FIELD', action: 'CREATE', description: 'Create field definitions' },
  { resource: 'FIELD', action: 'EDIT', description: 'Edit field definitions' },
] as const;

export const PHASE4_PERMISSIONS = [
  { resource: 'EXPERIENCE', action: 'VIEW', description: 'View experience, locale, theme, translations' },
  { resource: 'EXPERIENCE', action: 'EDIT', description: 'Edit experience, branding, translations' },
  { resource: 'FORM', action: 'VIEW', description: 'View forms and runtime schemas' },
  { resource: 'FORM', action: 'CREATE', description: 'Create forms' },
  { resource: 'FORM', action: 'EDIT', description: 'Edit draft form schema' },
  { resource: 'FORM', action: 'VALIDATE', description: 'Validate form versions' },
  { resource: 'FORM', action: 'PUBLISH', description: 'Publish form versions' },
] as const;

export const PHASE5_PERMISSIONS = [
  { resource: 'INSURANCE_LOB', action: 'VIEW', description: 'View insurance LOBs' },
  { resource: 'INSURANCE_LOB', action: 'CREATE', description: 'Create insurance LOBs' },
  { resource: 'INSURANCE_LOB', action: 'EDIT', description: 'Edit insurance LOBs' },
  { resource: 'INSURANCE_PRODUCT', action: 'VIEW', description: 'View insurance products' },
  { resource: 'INSURANCE_PRODUCT', action: 'CREATE', description: 'Create insurance products' },
  { resource: 'INSURANCE_PRODUCT', action: 'EDIT', description: 'Edit insurance product structure' },
  { resource: 'INSURANCE_PRODUCT', action: 'VALIDATE', description: 'Validate product configuration versions' },
  { resource: 'INSURANCE_PRODUCT', action: 'SUBMIT', description: 'Submit product configuration to UAT' },
  { resource: 'INSURANCE_PRODUCT', action: 'APPROVE', description: 'Approve product configuration' },
  { resource: 'INSURANCE_PRODUCT', action: 'PUBLISH', description: 'Publish product configuration' },
  { resource: 'INSURANCE_PRODUCT', action: 'RETIRE', description: 'Retire product configuration' },
  { resource: 'INSURANCE_COVER', action: 'VIEW', description: 'View insurance covers' },
  { resource: 'INSURANCE_COVER', action: 'CREATE', description: 'Create insurance covers' },
  { resource: 'INSURANCE_COVER', action: 'EDIT', description: 'Edit insurance covers' },
  { resource: 'INSURANCE_RISK', action: 'VIEW', description: 'View insurance risk types' },
  { resource: 'INSURANCE_RISK', action: 'CREATE', description: 'Create insurance risk types' },
  { resource: 'INSURANCE_RISK', action: 'EDIT', description: 'Edit insurance risk types' },
  { resource: 'INSURANCE_TEMPLATE', action: 'VIEW', description: 'View product templates' },
  { resource: 'INSURANCE_TEMPLATE', action: 'CREATE', description: 'Create product templates' },
  { resource: 'INSURANCE_TEMPLATE', action: 'CLONE', description: 'Clone product from template' },
] as const;

export const PHASE6_PERMISSIONS = [
  { resource: 'QUOTE', action: 'VIEW', description: 'View quotes' },
  { resource: 'QUOTE', action: 'CREATE', description: 'Create quotes' },
  { resource: 'QUOTE', action: 'EDIT', description: 'Edit draft quotes' },
  { resource: 'QUOTE', action: 'VALIDATE', description: 'Validate quote inputs' },
  { resource: 'QUOTE', action: 'CALCULATE', description: 'Calculate quote premium' },
  { resource: 'QUOTE', action: 'SUBMIT', description: 'Submit quote for approval' },
  { resource: 'QUOTE', action: 'APPROVE', description: 'Approve quotes' },
  { resource: 'QUOTE', action: 'DECLINE', description: 'Decline quotes' },
] as const;

export const PHASE7_PERMISSIONS = [
  { resource: 'POLICY', action: 'VIEW', description: 'View policies' },
  { resource: 'POLICY', action: 'CREATE', description: 'Create policies' },
  { resource: 'POLICY', action: 'ISSUE', description: 'Issue policies from approved quotes' },
  { resource: 'POLICY', action: 'DOCUMENT_VIEW', description: 'View policy documents' },
  { resource: 'POLICY', action: 'DOCUMENT_GENERATE', description: 'Generate policy documents' },
] as const;

export const PHASE8_PERMISSIONS = [
  { resource: 'POLICY_TRANSACTION', action: 'VIEW', description: 'View policy servicing transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'CREATE', description: 'Create policy servicing transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'EDIT', description: 'Edit draft policy transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'VALIDATE', description: 'Validate policy transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'SUBMIT', description: 'Submit policy transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'APPROVE', description: 'Approve or reject policy transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'EXECUTE', description: 'Execute policy transactions' },
  { resource: 'POLICY_TRANSACTION', action: 'CANCEL', description: 'Cancel policy transactions' },
] as const;

export const PHASE9_PERMISSIONS = [
  { resource: 'REINSURANCE', action: 'VIEW', description: 'View reinsurance configuration' },
  { resource: 'REINSURANCE', action: 'CREATE', description: 'Create reinsurance configuration' },
  { resource: 'REINSURANCE', action: 'EDIT', description: 'Edit reinsurance configuration' },
  { resource: 'REINSURANCE', action: 'VALIDATE', description: 'Validate reinsurance treaty versions' },
  { resource: 'REINSURANCE', action: 'SUBMIT', description: 'Submit reinsurance treaty versions' },
  { resource: 'REINSURANCE', action: 'APPROVE', description: 'Approve reinsurance treaty versions' },
  { resource: 'REINSURANCE', action: 'PUBLISH', description: 'Publish reinsurance treaty versions' },
  { resource: 'REINSURANCE', action: 'ALLOCATE', description: 'Calculate reinsurance allocations' },
  { resource: 'REINSURANCE', action: 'VIEW_ALLOCATION', description: 'View reinsurance allocations' },
] as const;

export const PHASE10_PERMISSIONS = [
  { resource: 'CLAIM', action: 'VIEW', description: 'View claims' },
  { resource: 'CLAIM', action: 'CREATE', description: 'Create FNOL / claims' },
  { resource: 'CLAIM', action: 'EDIT', description: 'Edit claims and notes' },
  { resource: 'CLAIM', action: 'VALIDATE', description: 'Verify claim coverage' },
  { resource: 'CLAIM', action: 'REFER', description: 'Refer claims' },
  { resource: 'CLAIM', action: 'APPROVE', description: 'Approve claims' },
  { resource: 'CLAIM', action: 'REJECT', description: 'Reject claims' },
  { resource: 'CLAIM', action: 'ASSIGN', description: 'Assign claim handlers' },
  { resource: 'CLAIM', action: 'RESERVE_VIEW', description: 'View claim reserves' },
  { resource: 'CLAIM', action: 'RESERVE_EDIT', description: 'Update claim reserves' },
  { resource: 'CLAIM', action: 'DOCUMENT_VIEW', description: 'View claim documents' },
  { resource: 'CLAIM', action: 'DOCUMENT_UPLOAD', description: 'Upload claim documents' },
] as const;

export const PHASE11_PERMISSIONS = [
  { resource: 'SETTLEMENT', action: 'VIEW', description: 'View claim settlements' },
  { resource: 'SETTLEMENT', action: 'CREATE', description: 'Create claim settlements' },
  { resource: 'SETTLEMENT', action: 'EDIT', description: 'Edit settlement inputs / assessments' },
  { resource: 'SETTLEMENT', action: 'CALCULATE', description: 'Recalculate settlements' },
  { resource: 'SETTLEMENT', action: 'SUBMIT', description: 'Submit settlements for approval' },
  { resource: 'SETTLEMENT', action: 'APPROVE', description: 'Approve settlements' },
  { resource: 'SETTLEMENT', action: 'REJECT', description: 'Reject settlements' },
  { resource: 'PAYMENT', action: 'VIEW', description: 'View claim payments' },
  { resource: 'PAYMENT', action: 'CREATE', description: 'Request claim payments' },
  { resource: 'PAYMENT', action: 'APPROVE', description: 'Approve claim payments' },
  { resource: 'PAYMENT', action: 'PROCESS', description: 'Process claim payments' },
  { resource: 'PAYMENT', action: 'CANCEL', description: 'Cancel claim payments' },
] as const;

export const PHASE12_PERMISSIONS = [
  { resource: 'FINANCE', action: 'VIEW', description: 'View finance configuration and journals' },
  { resource: 'FINANCE', action: 'CREATE', description: 'Create accounts, rules, and financial events' },
  { resource: 'FINANCE', action: 'EDIT', description: 'Edit finance configuration' },
  { resource: 'FINANCE', action: 'POST', description: 'Post journals' },
  { resource: 'FINANCE', action: 'REVERSE', description: 'Reverse posted journals' },
  { resource: 'FINANCE', action: 'PERIOD_MANAGE', description: 'Open and close accounting periods' },
  { resource: 'FINANCE', action: 'REPORT_VIEW', description: 'View ledger, trial balance, and statements' },
] as const;

export const PHASE13_PERMISSIONS = [
  { resource: 'DISTRIBUTION', action: 'VIEW', description: 'View distribution channels and producers' },
  { resource: 'DISTRIBUTION', action: 'CREATE', description: 'Create producers, appointments, and eligibility' },
  { resource: 'DISTRIBUTION', action: 'EDIT', description: 'Edit producers and distribution configuration' },
  { resource: 'DISTRIBUTION', action: 'APPROVE', description: 'Approve producers and appointments' },
  { resource: 'COMMISSION', action: 'VIEW', description: 'View commission rules and transactions' },
  { resource: 'COMMISSION', action: 'CREATE', description: 'Create commission rules' },
  { resource: 'COMMISSION', action: 'EDIT', description: 'Edit commission configuration' },
  { resource: 'COMMISSION', action: 'CALCULATE', description: 'Calculate commission transactions' },
  { resource: 'COMMISSION', action: 'APPROVE', description: 'Approve commission payables' },
  { resource: 'COMMISSION', action: 'REVERSE', description: 'Reverse commission transactions' },
  { resource: 'COMMISSION', action: 'REPORT_VIEW', description: 'View commission statements and reports' },
] as const;

export const PHASE14_PERMISSIONS = [
  { resource: 'OUTBOX', action: 'VIEW', description: 'View financial outbox / deferred accounting events' },
  { resource: 'OUTBOX', action: 'REPLAY', description: 'Replay dead or failed financial outbox events' },
] as const;

export const PHASE16_PERMISSIONS = [
  { resource: 'DOCUMENT', action: 'VIEW', description: 'View document types, templates, and generated documents' },
  { resource: 'DOCUMENT', action: 'CREATE', description: 'Create document templates' },
  { resource: 'DOCUMENT', action: 'EDIT', description: 'Edit draft document templates' },
  { resource: 'DOCUMENT', action: 'VALIDATE', description: 'Validate document template versions' },
  { resource: 'DOCUMENT', action: 'SUBMIT', description: 'Submit document templates to UAT' },
  { resource: 'DOCUMENT', action: 'APPROVE', description: 'Approve document templates' },
  { resource: 'DOCUMENT', action: 'PUBLISH', description: 'Publish document template versions' },
  { resource: 'DOCUMENT', action: 'GENERATE', description: 'Request document generation' },
  { resource: 'DOCUMENT', action: 'DOWNLOAD', description: 'Download generated documents' },
  { resource: 'DOCUMENT', action: 'REGENERATE', description: 'Regenerate documents with a new template version' },
] as const;

export const PHASE17_PERMISSIONS = [
  { resource: 'WORKFLOW', action: 'VIEW', description: 'View workflow definitions and instances' },
  { resource: 'WORKFLOW', action: 'CREATE', description: 'Create workflow definitions' },
  { resource: 'WORKFLOW', action: 'EDIT', description: 'Edit draft workflow definitions/versions' },
  { resource: 'WORKFLOW', action: 'VALIDATE', description: 'Validate workflow versions' },
  { resource: 'WORKFLOW', action: 'SUBMIT', description: 'Submit workflow versions to UAT' },
  { resource: 'WORKFLOW', action: 'APPROVE', description: 'Approve workflow versions' },
  { resource: 'WORKFLOW', action: 'PUBLISH', description: 'Publish workflow versions' },
  { resource: 'WORKFLOW', action: 'START', description: 'Start workflow instances' },
  { resource: 'WORKFLOW', action: 'CANCEL', description: 'Cancel running workflow instances' },
  { resource: 'WORKFLOW', action: 'TASK_VIEW', description: 'View workflow tasks and inbox' },
  { resource: 'WORKFLOW', action: 'TASK_CLAIM', description: 'Claim workflow tasks' },
  { resource: 'WORKFLOW', action: 'TASK_APPROVE', description: 'Approve workflow tasks' },
  { resource: 'WORKFLOW', action: 'TASK_REJECT', description: 'Reject or rework workflow tasks' },
  { resource: 'WORKFLOW', action: 'TASK_DELEGATE', description: 'Delegate workflow tasks' },
  { resource: 'WORKFLOW', action: 'TASK_ESCALATE', description: 'Escalate workflow tasks' },
  { resource: 'WORKFLOW', action: 'TASK_RELEASE', description: 'Release claimed workflow tasks' },
] as const;

export const PHASE18_PERMISSIONS = [
  { resource: 'NOTIFICATION', action: 'VIEW', description: 'View notification definitions' },
  { resource: 'NOTIFICATION', action: 'CREATE', description: 'Create notification definitions' },
  { resource: 'NOTIFICATION', action: 'EDIT', description: 'Edit notification definitions' },
  { resource: 'NOTIFICATION', action: 'VALIDATE', description: 'Validate notification versions/templates' },
  { resource: 'NOTIFICATION', action: 'PUBLISH', description: 'Publish notification definitions/templates' },
  { resource: 'NOTIFICATION', action: 'SEND', description: 'Publish notification events / send' },
  { resource: 'NOTIFICATION', action: 'RETRY', description: 'Retry failed notification deliveries' },
  { resource: 'NOTIFICATION', action: 'PROVIDER_MANAGE', description: 'Manage notification providers' },
  { resource: 'NOTIFICATION', action: 'TEMPLATE_VIEW', description: 'View notification templates' },
  { resource: 'NOTIFICATION', action: 'TEMPLATE_CREATE', description: 'Create notification templates' },
  { resource: 'NOTIFICATION', action: 'TEMPLATE_EDIT', description: 'Edit notification templates' },
  { resource: 'NOTIFICATION', action: 'DELIVERY_VIEW', description: 'View notification deliveries and dashboard' },
  { resource: 'NOTIFICATION', action: 'PREFERENCE_MANAGE', description: 'Manage own notification preferences' },
] as const;

/** Phase 19 — tenant onboarding / SaaS administration (extends Phase 2 TENANT:VIEW/EDIT) */
export const PHASE19_PERMISSIONS = [
  { resource: 'TENANT', action: 'CREATE', description: 'Create tenants (platform admin)' },
  { resource: 'TENANT', action: 'ACTIVATE', description: 'Activate tenants' },
  { resource: 'TENANT', action: 'SUSPEND', description: 'Suspend tenants' },
  { resource: 'TENANT', action: 'DEACTIVATE', description: 'Deactivate tenants' },
  { resource: 'ONBOARDING', action: 'VIEW', description: 'View tenant onboarding' },
  { resource: 'ONBOARDING', action: 'EDIT', description: 'Edit onboarding progress' },
  { resource: 'ONBOARDING', action: 'COMPLETE', description: 'Complete onboarding' },
  { resource: 'ONBOARDING', action: 'OVERRIDE', description: 'Override / skip required onboarding steps' },
  { resource: 'TENANT_TEMPLATE', action: 'VIEW', description: 'View onboarding templates' },
  { resource: 'TENANT_TEMPLATE', action: 'CREATE', description: 'Create onboarding templates' },
  { resource: 'TENANT_TEMPLATE', action: 'CLONE', description: 'Clone configuration / templates' },
  { resource: 'TENANT_TEMPLATE', action: 'IMPORT', description: 'Import configuration packages' },
  { resource: 'TENANT_TEMPLATE', action: 'EXPORT', description: 'Export configuration packages' },
  { resource: 'TENANT_CONFIGURATION', action: 'VIEW', description: 'View tenant configuration packages' },
  { resource: 'TENANT_CONFIGURATION', action: 'EDIT', description: 'Edit tenant configuration packages' },
] as const;

/**
 * Permissions reserved for the platform operator tenant.
 * Regular TENANT_ADMIN must not receive these (prevents cross-tenant escape).
 */
export const PLATFORM_ONLY_PERMISSION_KEYS = new Set([
  'TENANT:CREATE',
  'TENANT:ACTIVATE',
  'TENANT:SUSPEND',
  'TENANT:DEACTIVATE',
  'ONBOARDING:OVERRIDE',
  'TENANT_TEMPLATE:CREATE',
  'TENANT_TEMPLATE:CLONE',
  'TENANT_TEMPLATE:IMPORT',
  'TENANT_TEMPLATE:EXPORT',
]);

export const PLATFORM_PERMISSIONS = [
  ...PHASE2_PERMISSIONS,
  ...PHASE3_PERMISSIONS,
  ...PHASE4_PERMISSIONS,
  ...PHASE5_PERMISSIONS,
  ...PHASE6_PERMISSIONS,
  ...PHASE7_PERMISSIONS,
  ...PHASE8_PERMISSIONS,
  ...PHASE9_PERMISSIONS,
  ...PHASE10_PERMISSIONS,
  ...PHASE11_PERMISSIONS,
  ...PHASE12_PERMISSIONS,
  ...PHASE13_PERMISSIONS,
  ...PHASE14_PERMISSIONS,
  ...PHASE16_PERMISSIONS,
  ...PHASE17_PERMISSIONS,
  ...PHASE18_PERMISSIONS,
  ...PHASE19_PERMISSIONS,
] as const;

export type PlatformPermissionDef = (typeof PLATFORM_PERMISSIONS)[number];
