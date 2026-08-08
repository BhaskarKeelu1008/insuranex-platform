export const CONFIG_SCOPES = [
  'PLATFORM',
  'COUNTRY',
  'TENANT',
  'BUSINESS_UNIT',
  'PRODUCT',
  'PRODUCT_VERSION',
] as const;

export type ConfigScope = (typeof CONFIG_SCOPES)[number];

export const CONFIG_COMPONENT_TYPES = [
  'GENERIC',
  'MODULE',
  'MENU',
  'SCREEN',
  'FIELD',
  'FIELD_GROUP',
  'FORM',
  'FORM_VERSION',
  'PRODUCT',
  'PRODUCT_VERSION',
  'RULE',
  'RATING',
  'WORKFLOW',
  'DOCUMENT',
  'NOTIFICATION',
] as const;

export type ConfigComponentType = (typeof CONFIG_COMPONENT_TYPES)[number];

/** Phase 3 lifecycle (aligned with docs; Product Factory may add SIMULATION/TESTING later). */
export const CONFIG_STATUSES = [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
] as const;

export type ConfigStatus = (typeof CONFIG_STATUSES)[number];

export const FIELD_TECHNICAL_TYPES = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'INTEGER',
  'DECIMAL',
  'BOOLEAN',
  'DATE',
  'DATETIME',
  'CURRENCY',
  'SELECT',
  'MULTI_SELECT',
  'FILE',
  'REFERENCE',
  'ADDRESS',
  'TABLE',
] as const;

export type FieldTechnicalType = (typeof FIELD_TECHNICAL_TYPES)[number];

export const FIELD_LIBRARY_TIERS = [
  'SYSTEM',
  'PLATFORM',
  'TENANT',
  'PRODUCT',
  'CUSTOM',
] as const;

export type FieldLibraryTier = (typeof FIELD_LIBRARY_TIERS)[number];

export const FIELD_OPTIONS_SOURCES = ['STATIC', 'REFERENCE', 'DYNAMIC'] as const;
export type FieldOptionsSource = (typeof FIELD_OPTIONS_SOURCES)[number];

/** Allowed status transitions for configuration versions. */
export const CONFIG_STATUS_TRANSITIONS: Record<ConfigStatus, readonly ConfigStatus[]> = {
  DRAFT: ['VALIDATED', 'RETIRED'],
  VALIDATED: ['DRAFT', 'UAT', 'RETIRED'],
  UAT: ['VALIDATED', 'APPROVED', 'RETIRED'],
  APPROVED: ['UAT', 'PUBLISHED', 'RETIRED'],
  PUBLISHED: ['SUPERSEDED', 'RETIRED'],
  SUPERSEDED: [],
  RETIRED: [],
};

export function canTransitionConfigStatus(from: ConfigStatus, to: ConfigStatus): boolean {
  return CONFIG_STATUS_TRANSITIONS[from].includes(to);
}

export function assertConfigStatusTransition(from: ConfigStatus, to: ConfigStatus): void {
  if (!canTransitionConfigStatus(from, to)) {
    throw new Error(`Invalid configuration status transition: ${from} → ${to}`);
  }
}

export function isMutableConfigStatus(status: ConfigStatus): boolean {
  return status === 'DRAFT' || status === 'VALIDATED';
}

export function isPublishedLocked(status: ConfigStatus): boolean {
  return status === 'PUBLISHED' || status === 'SUPERSEDED' || status === 'RETIRED';
}
