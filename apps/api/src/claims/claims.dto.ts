import { z } from 'zod';

export const fnolSchema = z.object({
  policyId: z.string().uuid(),
  lossDate: z.string().datetime(),
  lossLocation: z.string().optional().nullable(),
  lossType: z.string().optional().nullable(),
  lossDescription: z.string().optional().nullable(),
  estimatedLoss: z.string().default('0'),
  claimantDisplayName: z.string().optional().nullable(),
  policyRiskIds: z.array(z.string().uuid()).optional().default([]),
  coverCodes: z.array(z.string()).min(1),
  fieldValues: z.record(z.string(), z.unknown()).optional().default({}),
  idempotencyKey: z.string().optional().nullable(),
  register: z.boolean().optional().default(true),
});

export const updateClaimSchema = z.object({
  lossDescription: z.string().optional().nullable(),
  lossLocation: z.string().optional().nullable(),
  fieldValues: z.record(z.string(), z.unknown()).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const reserveSchema = z.object({
  amount: z.string().min(1),
  reason: z.string().optional().nullable(),
  expectedVersion: z.number().int().positive(),
});

export const assignSchema = z.object({
  assigneeUserId: z.string().uuid(),
  assigneeRole: z.string().optional().default('INTERNAL_HANDLER'),
});

export const noteSchema = z.object({
  body: z.string().min(1),
  visibility: z.enum(['INTERNAL']).optional().default('INTERNAL'),
});

export const documentSchema = z.object({
  documentType: z
    .enum([
      'ACCIDENT_REPORT',
      'POLICE_REPORT',
      'PHOTO',
      'INVOICE',
      'RECEIPT',
      'SURVEY_REPORT',
      'IDENTITY_DOCUMENT',
      'OTHER',
    ])
    .default('OTHER'),
  fileName: z.string().min(1),
  contentType: z.string().optional().default('text/plain'),
  body: z.string().min(1),
});

export const decideSchema = z.object({
  notes: z.string().optional().nullable(),
  expectedVersion: z.number().int().positive().optional(),
});

export type FnolDto = z.infer<typeof fnolSchema>;
export type UpdateClaimDto = z.infer<typeof updateClaimSchema>;
export type ReserveDto = z.infer<typeof reserveSchema>;
export type AssignDto = z.infer<typeof assignSchema>;
export type NoteDto = z.infer<typeof noteSchema>;
export type DocumentDto = z.infer<typeof documentSchema>;
export type DecideDto = z.infer<typeof decideSchema>;
