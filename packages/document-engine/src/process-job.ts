/**
 * Standalone document job processor for apps/worker (no Nest DI).
 */
import {
  documentGenerationJobs,
  documents,
  policyDocuments,
  type Database,
} from '@insuranex/database';
import { and, eq } from 'drizzle-orm';

import { buildDocumentContext, resolveDocumentLocale } from './context';
import {
  findDocumentByGenerationKey,
  loadPublishedTemplateVersion,
  type ClaimedDocumentJob,
} from './jobs';
import type { PdfRenderer } from './renderer';
import type { DocumentStorage } from './storage';

export async function processDocumentGenerationJob(
  db: Database,
  args: {
    job: ClaimedDocumentJob;
    storage: DocumentStorage;
    renderer: PdfRenderer;
    allocateDocumentNumber: (tenantId: string, documentTypeCode: string) => Promise<string>;
  },
): Promise<{ documentId: string }> {
  const { job } = args;
  if (job.documentId) {
    await db
      .update(documentGenerationJobs)
      .set({
        status: 'COMPLETED',
        processedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
        updatedAt: new Date(),
      })
      .where(and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)));
    return { documentId: job.documentId };
  }

  const existing = await findDocumentByGenerationKey(db, {
    tenantId: job.tenantId,
    generationKey: job.generationKey,
  });
  if (existing) {
    await db
      .update(documentGenerationJobs)
      .set({
        status: 'COMPLETED',
        documentId: existing.id,
        processedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
        updatedAt: new Date(),
      })
      .where(and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)));
    return { documentId: existing.id };
  }

  if (!job.templateVersionId) throw new Error('NOT_FOUND: templateVersionId');
  const loaded = await loadPublishedTemplateVersion(db, {
    tenantId: job.tenantId,
    templateVersionId: job.templateVersionId,
  });
  if (!loaded?.version) throw new Error('NOT_FOUND: template version');
  const version = loaded.version;
  const locale = resolveDocumentLocale(job.locale ?? version.locale);
  const snap = job.contextSnapshot as Record<string, unknown>;
  const documentNumber = await args.allocateDocumentNumber(job.tenantId, job.documentTypeCode);
  const context = buildDocumentContext({
    tenant: (snap.tenant as { code?: string; name?: string }) ?? {},
    brand: (snap.brand as Record<string, string>) ?? {},
    locale,
    document: {
      number: documentNumber,
      type: job.documentTypeCode,
      generatedAt: new Date().toISOString(),
    },
    policy: snap.policy as never,
    customer: snap.customer as never,
    producer: snap.producer as never,
    premium: snap.premium as never,
    risksSummary: String(snap.risksSummary ?? ''),
    coversSummary: String(snap.coversSummary ?? ''),
    claim: snap.claim as never,
    settlement: snap.settlement as never,
    commission: snap.commission as never,
  });

  const rendered = await args.renderer.render({
    bodyHtml: version.bodyHtml,
    headerHtml: version.headerHtml,
    footerHtml: version.footerHtml,
    css: version.css,
    context,
    page: {
      pageSize: version.pageSize,
      orientation: version.orientation,
      margins: version.margins as { top: string; right: string; bottom: string; left: string },
    },
    fileName: `${documentNumber}.pdf`,
  });

  const storageKey = `${job.tenantId}/documents/${job.sourceType}/${job.sourceId}/${rendered.fileName}`;
  const stored = await args.storage.save({
    tenantId: job.tenantId,
    storageKey,
    fileName: rendered.fileName,
    contentType: rendered.contentType,
    body: rendered.body,
  });

  let docId: string;
  try {
    const [doc] = await db
      .insert(documents)
      .values({
        tenantId: job.tenantId,
        documentTypeCode: job.documentTypeCode,
        documentNumber,
        sourceType: job.sourceType,
        sourceId: job.sourceId,
        sourceVersionId: job.sourceVersionId,
        templateId: version.templateId,
        templateVersionId: version.id,
        locale,
        fileName: stored.fileName,
        mimeType: stored.contentType,
        storageKey: stored.storageKey,
        checksum: stored.checksum,
        sizeBytes: stored.sizeBytes,
        status: 'READY',
        generationKey: job.generationKey,
        metadata: { templateVersionNumber: version.versionNumber, jobId: job.id },
        createdBy: job.requestedBy,
      })
      .returning();
    docId = doc!.id;
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
      const raced = await findDocumentByGenerationKey(db, {
        tenantId: job.tenantId,
        generationKey: job.generationKey,
      });
      if (raced) {
        await db
          .update(documentGenerationJobs)
          .set({
            status: 'COMPLETED',
            documentId: raced.id,
            processedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            updatedAt: new Date(),
          })
          .where(and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)));
        return { documentId: raced.id };
      }
    }
    throw err;
  }

  if (job.regenerateOfDocumentId) {
    await db
      .update(documents)
      .set({ status: 'SUPERSEDED', supersededByDocumentId: docId })
      .where(and(eq(documents.id, job.regenerateOfDocumentId), eq(documents.tenantId, job.tenantId)));
  }

  // Compatibility mirror for Phase 7 UI — only for classic policy issuance docs
  if (
    job.sourceType === 'POLICY' &&
    job.sourceVersionId &&
    (job.documentTypeCode === 'POLICY_SCHEDULE' || job.documentTypeCode === 'POLICY_CERTIFICATE')
  ) {
    try {
      await db.insert(policyDocuments).values({
        tenantId: job.tenantId,
        policyId: job.sourceId,
        policyVersionId: job.sourceVersionId,
        documentType: job.documentTypeCode,
        documentNumber,
        storageKey: stored.storageKey,
        contentType: stored.contentType,
        checksum: stored.checksum,
        fileName: stored.fileName,
        metadata: { documentId: docId, fromDocumentEngine: true },
        generatedBy: job.requestedBy,
      });
    } catch {
      // Compatibility mirror is best-effort when policy FKs are unavailable (tests / orphan sources).
    }
  }

  await db
    .update(documentGenerationJobs)
    .set({
      status: 'COMPLETED',
      documentId: docId,
      processedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      updatedAt: new Date(),
    })
    .where(and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)));

  return { documentId: docId };
}
