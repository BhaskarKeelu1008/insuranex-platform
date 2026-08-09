import { z } from 'zod';

const money = z.string().regex(/^\d+(\.\d+)?$/);

export const createSettlementSchema = z.object({
  claimedAmount: money.optional(),
  assessedAmount: money.optional(),
  coverLimit: money.nullable().optional(),
  sublimit: money.nullable().optional(),
  sumInsured: money.nullable().optional(),
  deductibleFixed: money.nullable().optional(),
  excessAmount: money.nullable().optional(),
  recoveryAmount: money.nullable().optional(),
  salvageAmount: money.nullable().optional(),
  depreciationPercent: z.string().nullable().optional(),
  deductibleType: z.enum(['FIXED', 'PERCENTAGE', 'PER_OCCURRENCE']).optional(),
  deductiblePercent: z.string().nullable().optional(),
  reason: z.string().max(2000).optional(),
  applyDepreciation: z.boolean().optional(),
  applyExcess: z.boolean().optional(),
  applyRecoveries: z.boolean().optional(),
  applySalvage: z.boolean().optional(),
});
export type CreateSettlementDto = z.infer<typeof createSettlementSchema>;

export const decideSettlementSchema = z.object({
  notes: z.string().max(2000).optional(),
});
export type DecideSettlementDto = z.infer<typeof decideSettlementSchema>;

export const createPaymentSchema = z.object({
  settlementVersionId: z.string().uuid(),
  amount: money,
  payeeRef: z.string().max(200).optional(),
  idempotencyKey: z.string().max(200).optional(),
});
export type CreatePaymentDto = z.infer<typeof createPaymentSchema>;

export const processPaymentSchema = z.object({
  succeed: z.boolean().default(true),
  failureReason: z.string().max(2000).optional(),
});
export type ProcessPaymentDto = z.infer<typeof processPaymentSchema>;

export const assessmentSchema = z.object({
  assessedAmount: money,
  summary: z.string().max(4000).optional(),
  assessorRole: z.string().max(100).optional(),
});
export type AssessmentDto = z.infer<typeof assessmentSchema>;

export const recoverySchema = z.object({
  recoveryType: z.string().max(100).default('THIRD_PARTY'),
  expectedAmount: money,
  notes: z.string().max(2000).optional(),
});
export type RecoveryDto = z.infer<typeof recoverySchema>;

export const salvageSchema = z.object({
  estimatedValue: money,
  notes: z.string().max(2000).optional(),
});
export type SalvageDto = z.infer<typeof salvageSchema>;
