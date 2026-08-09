import { z } from 'zod';

export const changeItemSchema = z.object({
  fieldKey: z.string().min(1),
  op: z.enum(['ADD', 'REMOVE', 'REPLACE', 'UPDATE']).default('UPDATE'),
  oldValue: z.unknown().optional(),
  newValue: z.unknown().optional(),
  section: z.string().optional(),
});

export const createTransactionSchema = z.object({
  transactionTypeCode: z.string().min(1),
  effectiveDate: z.string().datetime().optional(),
  reasonCode: z.string().optional().nullable(),
  reasonText: z.string().optional().nullable(),
  changes: z.array(changeItemSchema).default([]),
});

export const updateTransactionSchema = z.object({
  effectiveDate: z.string().datetime().optional(),
  reasonCode: z.string().optional().nullable(),
  reasonText: z.string().optional().nullable(),
  changes: z.array(changeItemSchema).optional(),
});

export const decideSchema = z.object({
  notes: z.string().optional().nullable(),
});

export type CreateTransactionDto = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionDto = z.infer<typeof updateTransactionSchema>;
export type DecideDto = z.infer<typeof decideSchema>;
