import { z } from 'zod';

export const createProgramSchema = z.object({
  code: z.string().min(1).max(64),
  nameKey: z.string().min(1),
  descriptionKey: z.string().optional().default(''),
  underwritingYear: z.number().int(),
  currencyCode: z.string().min(3).max(3),
  priority: z.number().int().optional().default(100),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().optional().nullable(),
});

export const createReinsurerSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1),
  legalName: z.string().optional().nullable(),
  countryCode: z.string().optional().nullable(),
  contactMetadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export const createBrokerSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1),
});

export const participantSchema = z.object({
  role: z.enum(['COMPANY', 'REINSURER', 'BROKER']),
  shareRate: z.string().min(1),
  reinsurerId: z.string().uuid().optional().nullable(),
  brokerId: z.string().uuid().optional().nullable(),
  code: z.string().optional(),
});

export const createTreatySchema = z.object({
  programId: z.string().uuid(),
  code: z.string().min(1).max(64),
  nameKey: z.string().min(1),
  descriptionKey: z.string().optional().default(''),
  treatyType: z.enum(['QUOTA_SHARE', 'SURPLUS', 'EXCESS_OF_LOSS', 'FACULTATIVE']),
  currencyCode: z.string().min(3).max(3),
  priority: z.number().int().optional().default(100),
  applicableLobs: z.array(z.string()).optional().default([]),
  applicableProducts: z.array(z.string()).optional().default([]),
  applicableCovers: z.array(z.string()).optional().default([]),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().optional().nullable(),
  companyRetentionRate: z.string().optional().nullable(),
  cededRate: z.string().optional().nullable(),
  retentionAmount: z.string().optional().nullable(),
  capacityLines: z.string().optional().nullable(),
  layerLimit: z.string().optional().nullable(),
  attachmentPoint: z.string().optional().nullable(),
  participants: z.array(participantSchema).optional().default([]),
  minSumInsured: z.string().optional().nullable(),
});

export const updateTreatyVersionSchema = z.object({
  companyRetentionRate: z.string().optional().nullable(),
  cededRate: z.string().optional().nullable(),
  retentionAmount: z.string().optional().nullable(),
  capacityLines: z.string().optional().nullable(),
  layerLimit: z.string().optional().nullable(),
  attachmentPoint: z.string().optional().nullable(),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional().nullable(),
  participants: z.array(participantSchema).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type CreateProgramDto = z.infer<typeof createProgramSchema>;
export type CreateReinsurerDto = z.infer<typeof createReinsurerSchema>;
export type CreateBrokerDto = z.infer<typeof createBrokerSchema>;
export type CreateTreatyDto = z.infer<typeof createTreatySchema>;
export type UpdateTreatyVersionDto = z.infer<typeof updateTreatyVersionSchema>;
