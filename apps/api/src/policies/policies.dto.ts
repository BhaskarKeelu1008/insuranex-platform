import { z } from 'zod';

export const issueFromQuoteSchema = z.object({
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional().nullable(),
  generateDocuments: z.boolean().optional(),
});

export const generateDocumentSchema = z.object({
  documentType: z
    .enum(['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE', 'ENDORSEMENT_CERTIFICATE'])
    .default('POLICY_SCHEDULE'),
});

export const listPoliciesQuerySchema = z.object({
  q: z.string().optional(),
  status: z.string().optional(),
  productId: z.string().uuid().optional(),
});

export type IssueFromQuoteDto = z.infer<typeof issueFromQuoteSchema>;
export type GenerateDocumentDto = z.infer<typeof generateDocumentSchema>;
