import { z } from 'zod';

export const createCommissionRuleSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  definition: z.record(z.string(), z.unknown()),
  effectiveFrom: z.string().optional(),
});
export type CreateCommissionRuleDto = z.infer<typeof createCommissionRuleSchema>;

export const calculateCommissionSchema = z.object({
  policyId: z.string().uuid(),
  sourceEvent: z.enum(['POLICY_ISSUED', 'ENDORSEMENT', 'CANCELLATION', 'MANUAL']),
  transactionType: z.enum(['EARNED', 'ADJUSTMENT', 'REVERSAL', 'REFUND']).optional(),
  premiumAdjustment: z.string().regex(/^-?\d+(\.\d+)?$/).optional(),
  splits: z
    .array(
      z.object({
        producerId: z.string().uuid(),
        shareRate: z.string(),
        producerRole: z.string().optional(),
      }),
    )
    .optional(),
  autoPostFinance: z.boolean().optional().default(true),
});
export type CalculateCommissionDto = z.infer<typeof calculateCommissionSchema>;

export const statementQuerySchema = z.object({
  producerId: z.string().uuid(),
  periodCode: z.string().min(1).max(32),
});
export type StatementQueryDto = z.infer<typeof statementQuerySchema>;
