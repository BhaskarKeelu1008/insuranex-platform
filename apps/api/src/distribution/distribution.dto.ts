import { z } from 'zod';

export const createChannelSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
});
export type CreateChannelDto = z.infer<typeof createChannelSchema>;

export const createProducerSchema = z.object({
  producerCode: z.string().min(1).max(64),
  producerType: z.enum([
    'INDIVIDUAL_AGENT',
    'AGENCY',
    'BROKER',
    'CORPORATE_AGENT',
    'PARTNER',
  ]),
  name: z.string().min(1).max(200),
  legalName: z.string().max(200).optional(),
  channelId: z.string().uuid().nullable().optional(),
  parentProducerId: z.string().uuid().nullable().optional(),
  email: z.string().email().optional(),
  phone: z.string().max(64).optional(),
  externalReference: z.string().max(100).optional(),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().nullable().optional(),
});
export type CreateProducerDto = z.infer<typeof createProducerSchema>;

export const updateProducerSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  legalName: z.string().max(200).nullable().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'SUSPENDED', 'TERMINATED']).optional(),
  channelId: z.string().uuid().nullable().optional(),
  parentProducerId: z.string().uuid().nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(64).nullable().optional(),
});
export type UpdateProducerDto = z.infer<typeof updateProducerSchema>;

export const createAppointmentSchema = z.object({
  lobId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable().optional(),
  reference: z.string().max(100).optional(),
});
export type CreateAppointmentDto = z.infer<typeof createAppointmentSchema>;

export const createLicenseSchema = z.object({
  licenseNumber: z.string().min(1).max(100),
  licenseType: z.string().min(1).max(100),
  issuingAuthority: z.string().max(200).optional(),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
});
export type CreateLicenseDto = z.infer<typeof createLicenseSchema>;

export const createEligibilitySchema = z.object({
  lobId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  channelId: z.string().uuid().nullable().optional(),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().nullable().optional(),
});
export type CreateEligibilityDto = z.infer<typeof createEligibilitySchema>;
