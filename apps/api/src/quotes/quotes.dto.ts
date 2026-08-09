import { z } from 'zod';

export const customerPartyTypeSchema = z.enum(['INDIVIDUAL', 'ORGANIZATION']);
export const quoteChannelSchema = z.enum(['AGENT', 'BROKER', 'DIRECT', 'PARTNER']);

export const quoteRiskInputSchema = z.object({
  riskTypeCode: z.string().min(1),
  sequence: z.number().int().positive().optional(),
  displayName: z.string().optional(),
  fieldValues: z.record(z.string(), z.unknown()).default({}),
});

export const quoteCoverInputSchema = z.object({
  coverCode: z.string().min(1),
  selected: z.boolean(),
  limitAmount: z.string().optional().nullable(),
  deductibleAmount: z.string().optional().nullable(),
  excessAmount: z.string().optional().nullable(),
  sublimitAmount: z.string().optional().nullable(),
});

export const createQuoteSchema = z.object({
  productId: z.string().uuid(),
  subClassId: z.string().uuid().optional().nullable(),
  currencyCode: z.string().min(3).max(3).optional(),
  channel: quoteChannelSchema.optional(),
  producerId: z.string().uuid().optional().nullable(),
  servicingProducerId: z.string().uuid().optional().nullable(),
  distributionChannelCode: z.string().max(64).optional().nullable(),
  customer: z.object({
    partyType: customerPartyTypeSchema.default('INDIVIDUAL'),
    displayName: z.string().min(1),
    email: z.string().email().optional().nullable(),
    phone: z.string().optional().nullable(),
    externalRef: z.string().optional().nullable(),
  }),
  effectiveDate: z.string().datetime().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  risks: z.array(quoteRiskInputSchema).optional(),
  covers: z.array(quoteCoverInputSchema).optional(),
  fieldValues: z.record(z.string(), z.unknown()).optional(),
});

export const updateQuoteSchema = z.object({
  customer: z
    .object({
      partyType: customerPartyTypeSchema.optional(),
      displayName: z.string().min(1).optional(),
      email: z.string().email().optional().nullable(),
      phone: z.string().optional().nullable(),
    })
    .optional(),
  subClassId: z.string().uuid().optional().nullable(),
  currencyCode: z.string().min(3).max(3).optional(),
  channel: quoteChannelSchema.optional(),
  effectiveDate: z.string().datetime().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  risks: z.array(quoteRiskInputSchema).optional(),
  covers: z.array(quoteCoverInputSchema).optional(),
  fieldValues: z.record(z.string(), z.unknown()).optional(),
});

export const approveDeclineSchema = z.object({
  notes: z.string().optional().nullable(),
});

export type CreateQuoteDto = z.infer<typeof createQuoteSchema>;
export type UpdateQuoteDto = z.infer<typeof updateQuoteSchema>;
export type ApproveDeclineDto = z.infer<typeof approveDeclineSchema>;
