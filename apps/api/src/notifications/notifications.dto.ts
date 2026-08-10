import { z } from 'zod';

export const createDefinitionSchema = z.object({
  code: z.string().min(2).max(120),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  eventCode: z.string().min(2).max(120),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).optional(),
  isMandatory: z.boolean().optional(),
});
export type CreateDefinitionDto = z.infer<typeof createDefinitionSchema>;

export const updateDefinitionSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional().nullable(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).optional(),
  isMandatory: z.boolean().optional(),
});
export type UpdateDefinitionDto = z.infer<typeof updateDefinitionSchema>;

export const createDefinitionVersionSchema = z.object({
  config: z.object({
    channels: z.array(z.enum(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP', 'PUSH'])).min(1),
    templateCode: z.string().min(1),
    recipients: z
      .array(
        z.object({
          type: z.enum([
            'USER',
            'CUSTOMER',
            'PRODUCER',
            'ROLE',
            'GROUP',
            'RESOURCE_OWNER',
            'ASSIGNED_USER',
            'DYNAMIC',
          ]),
          roleCode: z.string().optional(),
        }),
      )
      .min(1),
    routeKey: z.string().optional(),
    routeParams: z.record(z.string(), z.string()).optional(),
  }),
});
export type CreateDefinitionVersionDto = z.infer<typeof createDefinitionVersionSchema>;

export const createTemplateSchema = z.object({
  code: z.string().min(2).max(120),
  name: z.string().min(1).max(200),
  channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP', 'PUSH']),
  description: z.string().max(2000).optional(),
});
export type CreateTemplateDto = z.infer<typeof createTemplateSchema>;

export const updateTemplateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional().nullable(),
});
export type UpdateTemplateDto = z.infer<typeof updateTemplateSchema>;

export const createTemplateVersionSchema = z.object({
  locale: z.string().min(2).max(16).default('en-US'),
  subject: z.string().max(500).optional().nullable(),
  bodyText: z.string().max(50_000).optional().nullable(),
  bodyHtml: z.string().max(100_000).optional().nullable(),
  title: z.string().max(500).optional().nullable(),
  versionNumber: z.number().int().positive().optional(),
});
export type CreateTemplateVersionDto = z.infer<typeof createTemplateVersionSchema>;

export const updateTemplateVersionSchema = z.object({
  subject: z.string().max(500).optional().nullable(),
  bodyText: z.string().max(50_000).optional().nullable(),
  bodyHtml: z.string().max(100_000).optional().nullable(),
  title: z.string().max(500).optional().nullable(),
});
export type UpdateTemplateVersionDto = z.infer<typeof updateTemplateVersionSchema>;

export const previewTemplateSchema = z.object({
  locale: z.string().optional(),
  sampleContext: z.record(z.string(), z.unknown()).optional(),
});
export type PreviewTemplateDto = z.infer<typeof previewTemplateSchema>;

export const publishEventSchema = z.object({
  eventCode: z.string().min(2),
  resourceType: z.string().min(1),
  resourceId: z.string().uuid(),
  context: z.record(z.string(), z.unknown()).optional(),
  idempotencyKey: z.string().min(4).max(300),
  locale: z.string().optional(),
  scheduledAt: z.string().datetime().optional(),
});
export type PublishEventDto = z.infer<typeof publishEventSchema>;

export const patchPreferencesSchema = z.object({
  preferences: z.array(
    z.object({
      eventCode: z.string(),
      channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP', 'PUSH']),
      enabled: z.boolean(),
    }),
  ),
});
export type PatchPreferencesDto = z.infer<typeof patchPreferencesSchema>;
