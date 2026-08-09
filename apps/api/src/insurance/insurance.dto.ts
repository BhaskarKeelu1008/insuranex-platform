import { z } from 'zod';

const masterStatuses = ['DRAFT', 'ACTIVE', 'INACTIVE', 'RETIRED'] as const;
const coverAssignmentKinds = ['MANDATORY', 'OPTIONAL', 'EXTENSION'] as const;
const fieldTargetTypes = ['PRODUCT', 'SUB_CLASS', 'COVER', 'RISK_TYPE'] as const;
const configStatuses = [
  'DRAFT',
  'VALIDATED',
  'UAT',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
  'RETIRED',
] as const;

const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);

const nameKeySchema = z.string().trim().min(1).max(256);

export const createLobSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  iconRef: z.string().trim().max(256).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const updateLobSchema = z.object({
  nameKey: nameKeySchema.optional(),
  descriptionKey: z.string().trim().max(256).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  iconRef: z.string().trim().max(256).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createCoverSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  category: z.string().trim().min(1).max(64).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  limitConfig: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const updateCoverSchema = z.object({
  nameKey: nameKeySchema.optional(),
  descriptionKey: z.string().trim().max(256).optional(),
  category: z.string().trim().min(1).max(64).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  limitConfig: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createRiskTypeSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const updateRiskTypeSchema = z.object({
  nameKey: nameKeySchema.optional(),
  descriptionKey: z.string().trim().max(256).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createProductSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  lobId: z.string().uuid(),
  supportedCurrencies: z.array(z.string().trim().min(3).max(3)).optional(),
  supportedLocales: z.array(z.string().trim().min(2).max(16)).optional(),
  templateCode: z.string().trim().min(1).max(128).optional(),
  displayOrder: z.number().int().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const updateProductSchema = z.object({
  nameKey: nameKeySchema.optional(),
  descriptionKey: z.string().trim().max(256).optional(),
  lobId: z.string().uuid().optional(),
  businessStatus: z.enum(masterStatuses).optional(),
  supportedCurrencies: z.array(z.string().trim().min(3).max(3)).optional(),
  supportedLocales: z.array(z.string().trim().min(2).max(16)).optional(),
  displayOrder: z.number().int().optional(),
  pricingConfig: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  effectiveFrom: z.string().datetime().nullable().optional(),
  effectiveTo: z.string().datetime().nullable().optional(),
});

export const createSubClassSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  displayOrder: z.number().int().optional(),
  status: z.enum(masterStatuses).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createCoverAssignmentSchema = z.object({
  coverId: z.string().uuid(),
  subClassId: z.string().uuid().optional().nullable(),
  assignmentKind: z.enum(coverAssignmentKinds).optional(),
  mandatory: z.boolean().optional(),
  defaultSelected: z.boolean().optional(),
  displayOrder: z.number().int().optional(),
  eligibility: z.record(z.string(), z.unknown()).optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  exclusions: z.record(z.string(), z.unknown()).optional(),
  limitOverrides: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createProductRiskSchema = z.object({
  riskTypeId: z.string().uuid(),
  displayOrder: z.number().int().optional(),
  isPrimary: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const createFieldAssignmentSchema = z.object({
  targetType: z.enum(fieldTargetTypes),
  targetId: z.string().uuid(),
  fieldItemId: z.string().uuid(),
  section: z.string().trim().min(1).max(64).optional(),
  displayOrder: z.number().int().optional(),
  required: z.boolean().nullable().optional(),
  readOnly: z.boolean().nullable().optional(),
  visible: z.boolean().nullable().optional(),
  defaultValue: z.string().nullable().optional(),
  validationOverride: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const createTemplateSchema = z.object({
  code: codeSchema,
  nameKey: nameKeySchema,
  descriptionKey: z.string().trim().max(256).optional(),
  lobCode: codeSchema,
  status: z.enum(masterStatuses).optional(),
  sourceSnapshot: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const cloneTemplateSchema = z.object({
  newProductCode: codeSchema,
  nameKey: nameKeySchema.optional(),
  lobId: z.string().uuid(),
});

export const lifecycleTransitionSchema = z.object({
  toStatus: z.enum(configStatuses),
});

export type CreateLobDto = z.infer<typeof createLobSchema>;
export type UpdateLobDto = z.infer<typeof updateLobSchema>;
export type CreateCoverDto = z.infer<typeof createCoverSchema>;
export type UpdateCoverDto = z.infer<typeof updateCoverSchema>;
export type CreateRiskTypeDto = z.infer<typeof createRiskTypeSchema>;
export type UpdateRiskTypeDto = z.infer<typeof updateRiskTypeSchema>;
export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
export type CreateSubClassDto = z.infer<typeof createSubClassSchema>;
export type CreateCoverAssignmentDto = z.infer<typeof createCoverAssignmentSchema>;
export type CreateProductRiskDto = z.infer<typeof createProductRiskSchema>;
export type CreateFieldAssignmentDto = z.infer<typeof createFieldAssignmentSchema>;
export type CreateTemplateDto = z.infer<typeof createTemplateSchema>;
export type CloneTemplateDto = z.infer<typeof cloneTemplateSchema>;
export type LifecycleTransitionDto = z.infer<typeof lifecycleTransitionSchema>;
