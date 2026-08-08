import { z } from 'zod';

const scopes = [
  'PLATFORM',
  'COUNTRY',
  'TENANT',
  'BUSINESS_UNIT',
  'PRODUCT',
  'PRODUCT_VERSION',
] as const;

const componentTypes = [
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

const technicalTypes = [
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

const libraryTiers = ['SYSTEM', 'PLATFORM', 'TENANT', 'PRODUCT', 'CUSTOM'] as const;
const optionsSources = ['STATIC', 'REFERENCE', 'DYNAMIC'] as const;

export const createConfigurationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(128)
    .regex(/^[a-z][a-z0-9_.]*$/),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  scope: z.enum(scopes).default('TENANT'),
  componentType: z.enum(componentTypes),
  inheritsFromItemId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  dependencyItemIds: z.array(z.string().uuid()).optional(),
});

export const updateConfigurationDraftSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  dependencyItemIds: z.array(z.string().uuid()).optional(),
});

export const createFieldSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(128)
    .regex(/^[a-z][a-z0-9_.]*$/),
  name: z.string().trim().min(1).max(200),
  label: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  technicalType: z.enum(technicalTypes),
  semanticType: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z][A-Z0-9_]*$/),
  required: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  visible: z.boolean().optional(),
  defaultValue: z.string().optional(),
  optionsSource: z.enum(optionsSources).optional(),
  libraryTier: z.enum(libraryTiers).optional(),
  validation: z.record(z.string(), z.unknown()).optional(),
  formatting: z.record(z.string(), z.unknown()).optional(),
  translations: z.record(z.string(), z.string()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  options: z
    .array(
      z.object({
        value: z.string().min(1),
        label: z.string().min(1),
        sortOrder: z.number().int().optional(),
      }),
    )
    .optional(),
});

export const updateFieldSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  label: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  technicalType: z.enum(technicalTypes).optional(),
  semanticType: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z][A-Z0-9_]*$/)
    .optional(),
  required: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  visible: z.boolean().optional(),
  defaultValue: z.string().nullable().optional(),
  optionsSource: z.enum(optionsSources).optional(),
  libraryTier: z.enum(libraryTiers).optional(),
  validation: z.record(z.string(), z.unknown()).optional(),
  formatting: z.record(z.string(), z.unknown()).optional(),
  translations: z.record(z.string(), z.string()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type CreateConfigurationDto = z.infer<typeof createConfigurationSchema>;
export type UpdateConfigurationDraftDto = z.infer<typeof updateConfigurationDraftSchema>;
export type CreateFieldDto = z.infer<typeof createFieldSchema>;
export type UpdateFieldDto = z.infer<typeof updateFieldSchema>;
