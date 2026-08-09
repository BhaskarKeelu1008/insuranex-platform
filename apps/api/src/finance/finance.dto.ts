import { z } from 'zod';

export const createAccountSchema = z.object({
  accountCode: z.string().min(1).max(32),
  name: z.string().min(1).max(200),
  nameKey: z.string().min(1).max(200).optional(),
  accountType: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']),
  parentAccountId: z.string().uuid().nullable().optional(),
  currencyCode: z.string().max(8).nullable().optional(),
});
export type CreateAccountDto = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  parentAccountId: z.string().uuid().nullable().optional(),
});
export type UpdateAccountDto = z.infer<typeof updateAccountSchema>;

export const createPeriodSchema = z.object({
  periodCode: z.string().min(1).max(32),
  name: z.string().min(1).max(200),
  startsOn: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
  endsOn: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
});
export type CreatePeriodDto = z.infer<typeof createPeriodSchema>;

export const createRuleSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  eventType: z.string().min(1).max(64),
  definition: z.record(z.string(), z.unknown()),
  effectiveFrom: z.string().optional(),
});
export type CreateRuleDto = z.infer<typeof createRuleSchema>;

export const ingestEventSchema = z.object({
  eventType: z.string().min(1).max(64),
  sourceModule: z.string().min(1).max(64),
  sourceId: z.string().min(1).max(200),
  transactionDate: z.string().optional(),
  currencyCode: z.string().min(3).max(8),
  amount: z.string().regex(/^-?\d+(\.\d+)?$/),
  adjustment: z.string().regex(/^-?\d+(\.\d+)?$/).optional(),
  tax: z.string().regex(/^-?\d+(\.\d+)?$/).optional(),
  fee: z.string().regex(/^-?\d+(\.\d+)?$/).optional(),
  idempotencyKey: z.string().max(300).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  autoPost: z.boolean().optional().default(true),
});
export type IngestEventDto = z.infer<typeof ingestEventSchema>;

export const reverseJournalSchema = z.object({
  reason: z.string().max(2000).optional(),
});
export type ReverseJournalDto = z.infer<typeof reverseJournalSchema>;
