import { z } from 'zod';

export const createTenantSchema = z.object({
  code: z.string().min(2).max(64),
  name: z.string().min(1).max(200),
  displayName: z.string().max(200).optional(),
  legalName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().max(40).optional(),
  countryCode: z.string().max(8).optional(),
  address: z.string().max(500).optional(),
  website: z.string().max(300).optional(),
  defaultLocale: z.string().max(16).optional(),
  timezone: z.string().max(64).optional(),
  currencyCode: z.string().max(8).optional(),
  templateCode: z.string().max(120).optional().default('STANDARD_INSURANCE_TENANT'),
  admin: z
    .object({
      email: z.string().email(),
      password: z.string().min(8).max(128),
      firstName: z.string().min(1).max(100),
      lastName: z.string().min(1).max(100),
    })
    .optional(),
});
export type CreateTenantDto = z.infer<typeof createTenantSchema>;

export const updateTenantSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  displayName: z.string().max(200).optional().nullable(),
  legalName: z.string().max(200).optional().nullable(),
  registrationNumber: z.string().max(120).optional().nullable(),
  contactEmail: z.string().email().optional().nullable(),
  contactPhone: z.string().max(40).optional().nullable(),
  countryCode: z.string().max(8).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  website: z.string().max(300).optional().nullable(),
  expectedVersion: z.number().int().positive().optional(),
});
export type UpdateTenantDto = z.infer<typeof updateTenantSchema>;

export const skipStepSchema = z.object({
  reason: z.string().min(3).max(500).optional(),
});
export type SkipStepDto = z.infer<typeof skipStepSchema>;

export const createInvitationSchema = z.object({
  email: z.string().email(),
  roleCode: z.string().min(2).max(64).optional().default('OPERATIONS_USER'),
});
export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;

export const importPackageSchema = z.object({
  package: z.record(z.string(), z.unknown()),
  dryRun: z.boolean().optional().default(false),
});
export type ImportPackageDto = z.infer<typeof importPackageSchema>;

export const cloneConfigSchema = z.object({
  sourceTenantId: z.string().uuid(),
});
export type CloneConfigDto = z.infer<typeof cloneConfigSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8).max(128),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
});
export type AcceptInvitationDto = z.infer<typeof acceptInvitationSchema>;

/** Body-only shape — the token normally travels via the route path, not the body. */
export const acceptInvitationBodySchema = acceptInvitationSchema.partial({ token: true });
export type AcceptInvitationBodyDto = z.infer<typeof acceptInvitationBodySchema>;

export const cloneOnboardingTemplateSchema = z.object({
  code: z.string().min(2).max(120).optional(),
  name: z.string().min(1).max(200).optional(),
});
export type CloneOnboardingTemplateDto = z.infer<typeof cloneOnboardingTemplateSchema>;
