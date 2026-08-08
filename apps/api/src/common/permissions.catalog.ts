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

export const PLATFORM_PERMISSIONS = [
  ...PHASE2_PERMISSIONS,
  ...PHASE3_PERMISSIONS,
  ...PHASE4_PERMISSIONS,
] as const;

export type PlatformPermissionDef = (typeof PLATFORM_PERMISSIONS)[number];
