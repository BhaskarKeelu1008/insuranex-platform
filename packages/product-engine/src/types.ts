import {
  assertConfigStatusTransition,
  checksumPayload,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
} from '@insuranex/config-engine';

export type InsuranceMasterStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'RETIRED';
export type InsuranceBusinessStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'RETIRED';
export type CoverAssignmentKind = 'MANDATORY' | 'OPTIONAL' | 'EXTENSION';
export type FieldAssignmentTargetType = 'PRODUCT' | 'SUB_CLASS' | 'COVER' | 'RISK_TYPE';

export type ProductSnapshotFieldAssignment = {
  targetType: FieldAssignmentTargetType;
  targetId: string;
  fieldItemId: string;
  fieldCode?: string;
  section: string;
  displayOrder: number;
  required: boolean | null;
  readOnly: boolean | null;
  visible: boolean | null;
  defaultValue: string | null;
  validationOverride: Record<string, unknown>;
  metadata: Record<string, unknown>;
};

export type ProductSnapshot = {
  schemaVersion: 1;
  product: {
    id: string;
    code: string;
    nameKey: string;
    descriptionKey: string;
    lobCode: string;
    businessStatus: InsuranceBusinessStatus;
    supportedCurrencies: string[];
    supportedLocales: string[];
    pricingConfig: Record<string, unknown>;
    effectiveFrom: string | null;
    effectiveTo: string | null;
  };
  subClasses: Array<{
    id: string;
    code: string;
    nameKey: string;
    descriptionKey: string;
    displayOrder: number;
  }>;
  covers: Array<{
    assignmentId: string;
    coverCode: string;
    coverId: string;
    subClassCode: string | null;
    assignmentKind: CoverAssignmentKind;
    mandatory: boolean;
    defaultSelected: boolean;
    displayOrder: number;
    limitOverrides: Record<string, unknown>;
  }>;
  risks: Array<{
    riskTypeCode: string;
    riskTypeId: string;
    isPrimary: boolean;
    displayOrder: number;
    config: Record<string, unknown>;
  }>;
  fieldAssignments: ProductSnapshotFieldAssignment[];
};

export type FieldDefinitionDefaults = {
  required?: boolean;
  readOnly?: boolean;
  visible?: boolean;
};

export type FieldAssignmentOverrides = {
  required?: boolean | null;
  readOnly?: boolean | null;
  visible?: boolean | null;
};

/** Assignment overrides win; null/undefined falls back to field definition. */
export function resolveFieldBehavior(
  overrides: FieldAssignmentOverrides,
  defaults: FieldDefinitionDefaults,
): { required: boolean; readOnly: boolean; visible: boolean } {
  return {
    required: overrides.required ?? defaults.required ?? false,
    readOnly: overrides.readOnly ?? defaults.readOnly ?? false,
    visible: overrides.visible ?? defaults.visible ?? true,
  };
}

export type EffectiveWindow = {
  code: string;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
};

/**
 * Foundation overlap check: same tenant product code with ACTIVE business windows.
 * Returns conflicting code when ranges overlap (inclusive).
 */
export function findEffectiveDateOverlap(
  candidate: EffectiveWindow,
  existing: EffectiveWindow[],
): string | null {
  const cFrom = candidate.effectiveFrom?.getTime() ?? Number.NEGATIVE_INFINITY;
  const cTo = candidate.effectiveTo?.getTime() ?? Number.POSITIVE_INFINITY;
  for (const row of existing) {
    if (row.code !== candidate.code) continue;
    const from = row.effectiveFrom?.getTime() ?? Number.NEGATIVE_INFINITY;
    const to = row.effectiveTo?.getTime() ?? Number.POSITIVE_INFINITY;
    if (cFrom <= to && cTo >= from) {
      return row.code;
    }
  }
  return null;
}

export function buildProductSnapshotChecksum(snapshot: ProductSnapshot): string {
  return checksumPayload(snapshot as unknown as Record<string, unknown>);
}

export type TemplateCloneInput = {
  templateCode: string;
  newProductCode: string;
  lobCode: string;
  snapshot: ProductSnapshot;
};

export function prepareTemplateClone(input: TemplateCloneInput): ProductSnapshot {
  return {
    ...input.snapshot,
    schemaVersion: 1,
    product: {
      ...input.snapshot.product,
      id: '',
      code: input.newProductCode,
      lobCode: input.lobCode,
      businessStatus: 'DRAFT',
    },
  };
}

export {
  assertConfigStatusTransition,
  checksumPayload,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
};
