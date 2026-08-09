import { z } from 'zod';

export const createTemplateSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  documentTypeCode: z.string().min(1).max(64),
  description: z.string().optional().nullable(),
  defaultLocale: z.string().default('en-US'),
});
export type CreateTemplateDto = z.infer<typeof createTemplateSchema>;

export const updateTemplateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  defaultLocale: z.string().optional(),
});
export type UpdateTemplateDto = z.infer<typeof updateTemplateSchema>;

export const createTemplateVersionSchema = z.object({
  locale: z.string().default('en-US'),
  bodyHtml: z.string().min(1),
  headerHtml: z.string().optional().nullable(),
  footerHtml: z.string().optional().nullable(),
  css: z.string().optional().nullable(),
  pageSize: z.enum(['A4']).default('A4'),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  margins: z
    .object({
      top: z.string(),
      right: z.string(),
      bottom: z.string(),
      left: z.string(),
    })
    .optional(),
});
export type CreateTemplateVersionDto = z.infer<typeof createTemplateVersionSchema>;

export const updateTemplateVersionSchema = createTemplateVersionSchema.partial();
export type UpdateTemplateVersionDto = z.infer<typeof updateTemplateVersionSchema>;

export const generateDocumentSchema = z.object({
  documentTypeCode: z.string().min(1),
  sourceType: z.string().min(1),
  sourceId: z.string().uuid(),
  sourceVersionId: z.string().uuid().optional().nullable(),
  locale: z.string().optional().nullable(),
  templateVersionId: z.string().uuid().optional().nullable(),
  productId: z.string().uuid().optional().nullable(),
  sync: z.boolean().optional().default(false),
  idempotencyKey: z.string().optional().nullable(),
});
export type GenerateDocumentDto = z.infer<typeof generateDocumentSchema>;

export const previewTemplateSchema = z.object({
  locale: z.string().optional().default('en-US'),
  bodyHtml: z.string().optional(),
  headerHtml: z.string().optional().nullable(),
  footerHtml: z.string().optional().nullable(),
  css: z.string().optional().nullable(),
  pageSize: z.enum(['A4']).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
});
export type PreviewTemplateDto = z.infer<typeof previewTemplateSchema>;

export const createAssignmentSchema = z.object({
  templateId: z.string().uuid(),
  documentTypeCode: z.string().min(1),
  productId: z.string().uuid().optional().nullable(),
  lobId: z.string().uuid().optional().nullable(),
  locale: z.string().optional().nullable(),
  priority: z.number().int().optional().default(100),
});
export type CreateAssignmentDto = z.infer<typeof createAssignmentSchema>;
