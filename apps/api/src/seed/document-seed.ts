/**
 * Phase 16 — seed system document types + default published templates per tenant.
 */
import {
  documentTemplateAssignments,
  documentTemplates,
  documentTemplateVersions,
  documentTypes,
  type Database,
} from '@insuranex/database';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';

import {
  DEFAULT_CERTIFICATE_BODY,
  DEFAULT_CLAIM_ACK_BODY,
  DEFAULT_CLAIM_SETTLEMENT_BODY,
  DEFAULT_SCHEDULE_BODY,
  defaultTemplateCss,
} from '../documents/default-templates';

const SYSTEM_TYPES = [
  { code: 'POLICY_SCHEDULE', name: 'Policy Schedule', sourceTypes: ['POLICY'] },
  { code: 'POLICY_CERTIFICATE', name: 'Policy Certificate', sourceTypes: ['POLICY'] },
  { code: 'POLICY_WORDING', name: 'Policy Wording', sourceTypes: ['POLICY'] },
  { code: 'ENDORSEMENT_SCHEDULE', name: 'Endorsement Schedule', sourceTypes: ['POLICY'] },
  { code: 'ENDORSEMENT_CERTIFICATE', name: 'Endorsement Certificate', sourceTypes: ['POLICY'] },
  { code: 'CLAIM_ACKNOWLEDGEMENT', name: 'Claim Acknowledgement', sourceTypes: ['CLAIM'] },
  { code: 'CLAIM_SETTLEMENT', name: 'Claim Settlement', sourceTypes: ['CLAIM', 'SETTLEMENT'] },
  { code: 'PAYMENT_RECEIPT', name: 'Payment Receipt', sourceTypes: ['PAYMENT'] },
  { code: 'INVOICE', name: 'Invoice', sourceTypes: ['POLICY', 'FINANCE'] },
  { code: 'COMMISSION_STATEMENT', name: 'Commission Statement', sourceTypes: ['COMMISSION'] },
] as const;

export async function seedTenantDocuments(db: Database, tenantId: string, userId?: string | null) {
  for (const t of SYSTEM_TYPES) {
    const existing = await db
      .select()
      .from(documentTypes)
      .where(and(eq(documentTypes.code, t.code), eq(documentTypes.tenantId, tenantId)))
      .limit(1);
    if (!existing[0]) {
      await db.insert(documentTypes).values({
        tenantId,
        code: t.code,
        name: t.name,
        sourceTypes: [...t.sourceTypes],
        isSystem: true,
        status: 'ACTIVE',
      });
    }
  }

  await seedPublishedTemplate(db, {
    tenantId,
    userId,
    code: 'policy.schedule.default',
    name: 'Default Policy Schedule',
    documentTypeCode: 'POLICY_SCHEDULE',
    bodyHtml: DEFAULT_SCHEDULE_BODY,
  });
  await seedPublishedTemplate(db, {
    tenantId,
    userId,
    code: 'policy.certificate.default',
    name: 'Default Policy Certificate',
    documentTypeCode: 'POLICY_CERTIFICATE',
    bodyHtml: DEFAULT_CERTIFICATE_BODY,
  });
  await seedPublishedTemplate(db, {
    tenantId,
    userId,
    code: 'endorsement.schedule.default',
    name: 'Default Endorsement Schedule',
    documentTypeCode: 'ENDORSEMENT_SCHEDULE',
    bodyHtml: DEFAULT_SCHEDULE_BODY.replace('{{labels.schedule}}', 'Endorsement Schedule'),
  });
  await seedPublishedTemplate(db, {
    tenantId,
    userId,
    code: 'claim.acknowledgement.default',
    name: 'Default Claim Acknowledgement',
    documentTypeCode: 'CLAIM_ACKNOWLEDGEMENT',
    bodyHtml: DEFAULT_CLAIM_ACK_BODY,
  });
  await seedPublishedTemplate(db, {
    tenantId,
    userId,
    code: 'claim.settlement.default',
    name: 'Default Claim Settlement',
    documentTypeCode: 'CLAIM_SETTLEMENT',
    bodyHtml: DEFAULT_CLAIM_SETTLEMENT_BODY,
  });
}

async function seedPublishedTemplate(
  db: Database,
  args: {
    tenantId: string;
    userId?: string | null;
    code: string;
    name: string;
    documentTypeCode: string;
    bodyHtml: string;
  },
) {
  const [existing] = await db
    .select()
    .from(documentTemplates)
    .where(and(eq(documentTemplates.tenantId, args.tenantId), eq(documentTemplates.code, args.code)))
    .limit(1);
  if (existing) return;

  const [template] = await db
    .insert(documentTemplates)
    .values({
      tenantId: args.tenantId,
      code: args.code,
      name: args.name,
      documentTypeCode: args.documentTypeCode,
      status: 'PUBLISHED',
      defaultLocale: 'en-US',
      currentVersionNumber: 1,
      createdBy: args.userId ?? null,
      updatedBy: args.userId ?? null,
    })
    .returning();

  const checksum = createHash('sha256')
    .update([args.bodyHtml, defaultTemplateCss].join('\n'))
    .digest('hex');

  const [version] = await db
    .insert(documentTemplateVersions)
    .values({
      tenantId: args.tenantId,
      templateId: template!.id,
      versionNumber: 1,
      status: 'PUBLISHED',
      locale: 'en-US',
      bodyHtml: args.bodyHtml,
      headerHtml: '<div class="brand">{{brand.companyName}}</div>',
      footerHtml: '<span>{{brand.footer}}</span>',
      css: defaultTemplateCss,
      pageSize: 'A4',
      orientation: 'portrait',
      checksum,
      publishedAt: new Date(),
      publishedBy: args.userId ?? null,
      createdBy: args.userId ?? null,
      updatedBy: args.userId ?? null,
      declaredVariables: [
        'brand.companyName',
        'brand.footer',
        'policy.policyNumber',
        'customer.name',
        'premium.total',
      ],
    })
    .returning();

  await db.insert(documentTemplateAssignments).values({
    tenantId: args.tenantId,
    templateId: template!.id,
    documentTypeCode: args.documentTypeCode,
    priority: 100,
    status: 'ACTIVE',
  });

  void version;
}
