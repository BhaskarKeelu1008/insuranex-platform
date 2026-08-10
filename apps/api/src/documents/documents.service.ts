import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
} from '@insuranex/config-engine';
import {
  createDocumentStorageFromEnv,
  createPdfRendererFromEnv,
  buildDemoContext,
  buildDocumentContext,
  buildGenerationKey,
  DOCUMENT_VARIABLE_REGISTRY,
  findDocumentByGenerationKey,
  HtmlFallbackRenderer,
  interpolateTemplate,
  isDocumentRendererUnavailableError,
  loadPublishedTemplateVersion,
  resolveDocumentLocale,
  validateTemplateContent,
  type DocumentStorage,
  type PdfRenderer,
} from '@insuranex/document-engine';
import {
  documentGenerationJobs,
  documentNumberSequences,
  documents,
  documentTemplateAssignments,
  documentTemplates,
  documentTemplateVersions,
  documentTypes,
  policies,
  policyDocuments,
  policyVersions,
  claims,
  settlementVersions,
  tenantExperience,
  tenants,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  CreateAssignmentDto,
  CreateTemplateDto,
  CreateTemplateVersionDto,
  GenerateDocumentDto,
  PreviewTemplateDto,
  UpdateTemplateDto,
  UpdateTemplateVersionDto,
} from './documents.dto';

@Injectable()
export class DocumentsService {
  private readonly storage: DocumentStorage;
  private readonly renderer: PdfRenderer;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    @Optional()
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications?: NotificationsService,
  ) {
    this.storage = createDocumentStorageFromEnv(process.env);
    try {
      this.renderer = createPdfRendererFromEnv(process.env);
    } catch {
      this.renderer = new HtmlFallbackRenderer();
    }
  }

  // ── Catalog ───────────────────────────────────────────────

  async listDocumentTypes() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(documentTypes)
      .where(or(eq(documentTypes.tenantId, tenantId), isNull(documentTypes.tenantId)))
      .orderBy(asc(documentTypes.code));
    return { items };
  }

  async listVariables(documentTypeCode?: string) {
    const items = DOCUMENT_VARIABLE_REGISTRY.filter((v) => {
      if (!documentTypeCode || v.allowedDocumentTypes === '*') return true;
      return v.allowedDocumentTypes.includes(documentTypeCode);
    });
    return { items };
  }

  // ── Templates ─────────────────────────────────────────────

  async listTemplates(documentTypeCode?: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const filters = [eq(documentTemplates.tenantId, tenantId)];
    if (documentTypeCode) filters.push(eq(documentTemplates.documentTypeCode, documentTypeCode));
    const items = await this.db
      .select()
      .from(documentTemplates)
      .where(and(...filters))
      .orderBy(asc(documentTemplates.code));
    return { items };
  }

  async getTemplate(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, id);
    const versions = await this.db
      .select()
      .from(documentTemplateVersions)
      .where(
        and(eq(documentTemplateVersions.templateId, id), eq(documentTemplateVersions.tenantId, tenantId)),
      )
      .orderBy(desc(documentTemplateVersions.versionNumber));
    return { template, versions };
  }

  async createTemplate(dto: CreateTemplateDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(documentTemplates)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        documentTypeCode: dto.documentTypeCode,
        description: dto.description ?? null,
        defaultLocale: dto.defaultLocale,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'DOCUMENT_TEMPLATE',
      resourceId: row!.id,
      result: 'SUCCESS',
    });
    return { template: row };
  }

  async updateTemplate(id: string, dto: UpdateTemplateDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireTemplate(tenantId, id);
    const [row] = await this.db
      .update(documentTemplates)
      .set({
        ...(dto.name != null ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.defaultLocale != null ? { defaultLocale: dto.defaultLocale } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(documentTemplates.id, id), eq(documentTemplates.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'DOCUMENT_TEMPLATE',
      resourceId: id,
      result: 'SUCCESS',
    });
    return { template: row };
  }

  async createVersion(templateId: string, dto: CreateTemplateVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const template = await this.requireTemplate(tenantId, templateId);
    const validation = validateTemplateContent({
      bodyHtml: dto.bodyHtml,
      headerHtml: dto.headerHtml,
      footerHtml: dto.footerHtml,
      css: dto.css,
      documentTypeCode: template.documentTypeCode,
    });
    if (!validation.valid) {
      throw new AppError('VALIDATION_INVALID', 'Template validation failed', 400, {
        details: validation.errors,
      });
    }
    const [latest] = await this.db
      .select({ versionNumber: documentTemplateVersions.versionNumber })
      .from(documentTemplateVersions)
      .where(eq(documentTemplateVersions.templateId, templateId))
      .orderBy(desc(documentTemplateVersions.versionNumber))
      .limit(1);
    const versionNumber = (latest?.versionNumber ?? 0) + 1;
    const checksum = createHash('sha256')
      .update([dto.bodyHtml, dto.headerHtml ?? '', dto.footerHtml ?? '', dto.css ?? ''].join('\n'))
      .digest('hex');
    const [version] = await this.db
      .insert(documentTemplateVersions)
      .values({
        tenantId,
        templateId,
        versionNumber,
        status: 'DRAFT',
        locale: dto.locale,
        bodyHtml: dto.bodyHtml,
        headerHtml: dto.headerHtml ?? null,
        footerHtml: dto.footerHtml ?? null,
        css: dto.css ?? '',
        pageSize: dto.pageSize,
        orientation: dto.orientation,
        margins: dto.margins ?? { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
        declaredVariables: validation.variables,
        checksum,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.db
      .update(documentTemplates)
      .set({ currentVersionNumber: versionNumber, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(documentTemplates.id, templateId), eq(documentTemplates.tenantId, tenantId)));
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'DOCUMENT_TEMPLATE_VERSION',
      resourceId: version!.id,
      result: 'SUCCESS',
      metadata: { templateId, versionNumber },
    });
    return { version };
  }

  async updateVersion(templateId: string, versionId: string, dto: UpdateTemplateVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireTemplate(tenantId, templateId);
    const version = await this.requireVersion(tenantId, templateId, versionId);
    if (!isMutableConfigStatus(version.status as ConfigStatus)) {
      throw new AppError('CONFIGURATION_IMMUTABLE', 'Published template versions are immutable', 409);
    }
    const bodyHtml = dto.bodyHtml ?? version.bodyHtml;
    const headerHtml = dto.headerHtml !== undefined ? dto.headerHtml : version.headerHtml;
    const footerHtml = dto.footerHtml !== undefined ? dto.footerHtml : version.footerHtml;
    const css = dto.css !== undefined ? dto.css : version.css;
    const validation = validateTemplateContent({ bodyHtml, headerHtml, footerHtml, css });
    if (!validation.valid) {
      throw new AppError('VALIDATION_INVALID', 'Template validation failed', 400, {
        details: validation.errors,
      });
    }
    const checksum = createHash('sha256')
      .update([bodyHtml, headerHtml ?? '', footerHtml ?? '', css ?? ''].join('\n'))
      .digest('hex');
    const [updated] = await this.db
      .update(documentTemplateVersions)
      .set({
        ...(dto.locale != null ? { locale: dto.locale } : {}),
        bodyHtml,
        headerHtml,
        footerHtml,
        css: css ?? '',
        ...(dto.pageSize != null ? { pageSize: dto.pageSize } : {}),
        ...(dto.orientation != null ? { orientation: dto.orientation } : {}),
        ...(dto.margins != null ? { margins: dto.margins } : {}),
        declaredVariables: validation.variables,
        checksum,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(eq(documentTemplateVersions.id, versionId), eq(documentTemplateVersions.tenantId, tenantId)),
      )
      .returning();
    return { version: updated };
  }

  async validateVersion(templateId: string, versionId: string) {
    return this.transitionVersion(templateId, versionId, 'VALIDATED', 'VALIDATE');
  }

  async submitVersion(templateId: string, versionId: string) {
    return this.transitionVersion(templateId, versionId, 'UAT', 'SUBMIT');
  }

  async approveVersion(templateId: string, versionId: string) {
    return this.transitionVersion(templateId, versionId, 'APPROVED', 'APPROVE');
  }

  async publishVersion(templateId: string, versionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireTemplate(tenantId, templateId);
    const version = await this.requireVersion(tenantId, templateId, versionId);
    assertConfigStatusTransition(version.status as ConfigStatus, 'PUBLISHED');
    const validation = validateTemplateContent({
      bodyHtml: version.bodyHtml,
      headerHtml: version.headerHtml,
      footerHtml: version.footerHtml,
      css: version.css,
    });
    if (!validation.valid) {
      throw new AppError('VALIDATION_INVALID', 'Cannot publish invalid template', 400, {
        details: validation.errors,
      });
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(documentTemplateVersions)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(documentTemplateVersions.templateId, templateId),
            eq(documentTemplateVersions.tenantId, tenantId),
            eq(documentTemplateVersions.status, 'PUBLISHED'),
          ),
        );
      await tx
        .update(documentTemplateVersions)
        .set({
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedBy: userId,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(
          and(eq(documentTemplateVersions.id, versionId), eq(documentTemplateVersions.tenantId, tenantId)),
        );
      await tx
        .update(documentTemplates)
        .set({
          status: 'PUBLISHED',
          currentVersionNumber: version.versionNumber,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(documentTemplates.id, templateId), eq(documentTemplates.tenantId, tenantId)));
    });

    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'DOCUMENT_TEMPLATE_VERSION',
      resourceId: versionId,
      result: 'SUCCESS',
      metadata: { templateId, version: version.versionNumber },
    });
    return this.getTemplate(templateId);
  }

  async preview(templateId: string, versionId: string | undefined, dto: PreviewTemplateDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    let bodyHtml = dto.bodyHtml ?? '';
    let headerHtml = dto.headerHtml ?? '';
    let footerHtml = dto.footerHtml ?? '';
    let css = dto.css ?? '';
    let pageSize = dto.pageSize ?? 'A4';
    let orientation = dto.orientation ?? 'portrait';
    if (versionId) {
      const version = await this.requireVersion(tenantId, templateId, versionId);
      bodyHtml = dto.bodyHtml ?? version.bodyHtml;
      headerHtml = dto.headerHtml ?? version.headerHtml ?? '';
      footerHtml = dto.footerHtml ?? version.footerHtml ?? '';
      css = dto.css ?? version.css;
      pageSize = (dto.pageSize as 'A4') ?? (version.pageSize as 'A4');
      orientation = (dto.orientation as 'portrait' | 'landscape') ?? (version.orientation as 'portrait');
    }
    const context = buildDemoContext(dto.locale);
    const html = interpolateTemplate(bodyHtml, context);
    let rendered;
    try {
      rendered = await this.renderer.render({
        bodyHtml,
        headerHtml,
        footerHtml,
        css,
        context,
        page: {
          pageSize,
          orientation,
          margins: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
        },
        fileName: `preview-${dto.locale}.pdf`,
      });
    } catch (err) {
      if (isDocumentRendererUnavailableError(err)) {
        throw new AppError(
          'DOCUMENT_RENDERER_UNAVAILABLE',
          'PDF renderer is unavailable',
          503,
        );
      }
      throw err;
    }
    return {
      preview: {
        html,
        contentType: rendered.contentType,
        base64: rendered.body.toString('base64'),
        fileName: rendered.fileName,
      },
    };
  }

  async createAssignment(dto: CreateAssignmentDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireTemplate(tenantId, dto.templateId);
    const [row] = await this.db
      .insert(documentTemplateAssignments)
      .values({
        tenantId,
        templateId: dto.templateId,
        documentTypeCode: dto.documentTypeCode,
        productId: dto.productId ?? null,
        lobId: dto.lobId ?? null,
        locale: dto.locale ?? null,
        priority: dto.priority ?? 100,
      })
      .returning();
    return { assignment: row };
  }

  // ── Generated documents ───────────────────────────────────

  async listDocuments(query?: {
    page?: string | number;
    pageSize?: string | number;
    sourceType?: string;
    sourceId?: string;
    documentTypeCode?: string;
  }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(documents.tenantId, tenantId)];
    if (query?.sourceType) filters.push(eq(documents.sourceType, query.sourceType));
    if (query?.sourceId) filters.push(eq(documents.sourceId, query.sourceId));
    if (query?.documentTypeCode) filters.push(eq(documents.documentTypeCode, query.documentTypeCode));
    const where = and(...filters);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(documents)
      .where(where);
    const items = await this.db
      .select()
      .from(documents)
      .where(where)
      .orderBy(desc(documents.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getDocument(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [doc] = await this.db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
      .limit(1);
    if (!doc) throw new AppError('NOT_FOUND', 'Document not found', 404);
    return { document: doc };
  }

  async downloadDocument(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const { document } = await this.getDocument(id);
    const bytes = await this.storage.read(document.storageKey);
    await this.audit.write({
      action: 'DOWNLOAD',
      resourceType: 'DOCUMENT',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { actor: userId, tenantId },
    });
    return {
      document,
      bytes,
      contentType: document.mimeType,
      fileName: document.fileName,
    };
  }

  async generate(dto: GenerateDocumentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    return this.enqueueGeneration({
      tenantId,
      userId,
      dto,
    });
  }

  async regenerate(documentId: string, locale?: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const { document } = await this.getDocument(documentId);
    return this.enqueueGeneration({
      tenantId,
      userId,
      dto: {
        documentTypeCode: document.documentTypeCode,
        sourceType: document.sourceType,
        sourceId: document.sourceId,
        sourceVersionId: document.sourceVersionId,
        locale: locale ?? document.locale,
        sync: false,
      },
      regenerateOfDocumentId: documentId,
    });
  }

  /**
   * Enqueue (or sync-process) document generation.
   * Used by policies/endorsements/claims integrations.
   */
  async enqueueGeneration(args: {
    tenantId: string;
    userId?: string | null;
    dto: GenerateDocumentDto;
    regenerateOfDocumentId?: string;
    contextSnapshot?: Record<string, unknown>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db?: any;
  }) {
    const db = args.db ?? this.db;
    const templateVersion = await this.resolveTemplateVersion({
      tenantId: args.tenantId,
      documentTypeCode: args.dto.documentTypeCode,
      locale: args.dto.locale,
      templateVersionId: args.dto.templateVersionId,
      productId: args.dto.productId,
      db,
    });
    if (!templateVersion) {
      throw new AppError('NOT_FOUND', 'No published document template for type', 404);
    }

    const regenerateSalt = args.regenerateOfDocumentId ? randomUUID() : null;
    const generationKey =
      args.dto.idempotencyKey?.trim() ||
      buildGenerationKey({
        sourceType: args.dto.sourceType,
        sourceId: args.dto.sourceId,
        sourceVersionId: args.dto.sourceVersionId,
        documentTypeCode: args.dto.documentTypeCode,
        templateVersionId: templateVersion.id,
        regenerateSalt,
      });

    const existingDoc = await findDocumentByGenerationKey(db, {
      tenantId: args.tenantId,
      generationKey,
    });
    if (existingDoc && !args.regenerateOfDocumentId) {
      return { document: existingDoc, job: null, idempotent: true };
    }

    const [existingJob] = await db
      .select()
      .from(documentGenerationJobs)
      .where(
        and(
          eq(documentGenerationJobs.tenantId, args.tenantId),
          eq(documentGenerationJobs.generationKey, generationKey),
        ),
      )
      .limit(1);
    if (existingJob && !args.regenerateOfDocumentId) {
      return { document: null, job: existingJob, idempotent: true };
    }

    const contextSnapshot =
      args.contextSnapshot ??
      (await this.buildSourceContextSnapshot({
        tenantId: args.tenantId,
        dto: args.dto,
        locale: resolveDocumentLocale(args.dto.locale ?? templateVersion.locale),
        db,
      }));

    // Sync path locks immediately so the worker cannot claim the same job mid-render.
    const syncNow = args.dto.sync ? new Date() : null;
    const [job] = await db
      .insert(documentGenerationJobs)
      .values({
        tenantId: args.tenantId,
        documentTypeCode: args.dto.documentTypeCode,
        sourceType: args.dto.sourceType,
        sourceId: args.dto.sourceId,
        sourceVersionId: args.dto.sourceVersionId ?? null,
        locale: resolveDocumentLocale(args.dto.locale ?? templateVersion.locale),
        regenerateOfDocumentId: args.regenerateOfDocumentId ?? null,
        templateVersionId: templateVersion.id,
        generationKey,
        status: args.dto.sync ? 'PROCESSING' : 'PENDING',
        attemptCount: args.dto.sync ? 1 : 0,
        lockedAt: syncNow,
        lockedBy: args.dto.sync ? 'api-sync' : null,
        requestedBy: args.userId ?? null,
        correlationId: RequestContext.tryGet()?.correlationId ?? null,
        contextSnapshot,
      })
      .returning();

    await this.audit.write({
      action: 'GENERATE',
      resourceType: 'DOCUMENT_JOB',
      resourceId: job!.id,
      result: 'SUCCESS',
      tenantId: args.tenantId,
      actorUserId: args.userId,
      metadata: {
        documentTypeCode: args.dto.documentTypeCode,
        sourceType: args.dto.sourceType,
        sourceId: args.dto.sourceId,
      },
    });

    if (args.dto.sync) {
      const document = await this.processJobNow(job!.id, args.tenantId);
      return { document, job, idempotent: false };
    }
    return { document: null, job, idempotent: false };
  }

  async processJobNow(jobId: string, tenantId?: string) {
    const tid = tenantId ?? RequestContext.requirePrincipal().tenantId;
    const [job] = await this.db
      .select()
      .from(documentGenerationJobs)
      .where(and(eq(documentGenerationJobs.id, jobId), eq(documentGenerationJobs.tenantId, tid)))
      .limit(1);
    if (!job) throw new AppError('NOT_FOUND', 'Document job not found', 404);
    return this.processClaimedJob(job);
  }

  /** Worker entry — process a claimed job within tenant boundary. */
  async processClaimedJob(job: typeof documentGenerationJobs.$inferSelect) {
    const existingByKey = await findDocumentByGenerationKey(this.db, {
      tenantId: job.tenantId,
      generationKey: job.generationKey,
    });
    if (existingByKey) {
      await this.db
        .update(documentGenerationJobs)
        .set({
          status: 'COMPLETED',
          documentId: existingByKey.id,
          processedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)),
        );
      return existingByKey;
    }

    const loaded = job.templateVersionId
      ? await loadPublishedTemplateVersion(this.db, {
          tenantId: job.tenantId,
          templateVersionId: job.templateVersionId,
        })
      : null;
    if (!loaded?.version) throw new Error('NOT_FOUND: template version');

    const version = loaded.version;
    const locale = resolveDocumentLocale(job.locale ?? version.locale);
    const snap = job.contextSnapshot as Record<string, unknown>;
    const documentNumber = await this.allocateDocumentNumber(job.tenantId, job.documentTypeCode);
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

    let rendered;
    try {
      rendered = await this.renderer.render({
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
    } catch (err) {
      if (isDocumentRendererUnavailableError(err)) {
        throw new AppError(
          'DOCUMENT_RENDERER_UNAVAILABLE',
          'PDF renderer is unavailable',
          503,
        );
      }
      throw err;
    }

    const storageKey = `${job.tenantId}/documents/${job.sourceType}/${job.sourceId}/${rendered.fileName}`;
    const stored = await this.storage.save({
      tenantId: job.tenantId,
      storageKey,
      fileName: rendered.fileName,
      contentType: rendered.contentType,
      body: rendered.body,
    });

    let doc: typeof documents.$inferSelect;
    try {
      const [inserted] = await this.db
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
          metadata: {
            templateVersionNumber: version.versionNumber,
            jobId: job.id,
          },
          createdBy: job.requestedBy,
        })
        .returning();
      doc = inserted!;
    } catch (err) {
      // Concurrent worker/API completion — treat unique generation_key as success.
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        const raced = await findDocumentByGenerationKey(this.db, {
          tenantId: job.tenantId,
          generationKey: job.generationKey,
        });
        if (raced) {
          await this.db
            .update(documentGenerationJobs)
            .set({
              status: 'COMPLETED',
              documentId: raced.id,
              processedAt: new Date(),
              lockedAt: null,
              lockedBy: null,
              updatedAt: new Date(),
            })
            .where(
              and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)),
            );
          return raced;
        }
      }
      throw err;
    }

    if (job.regenerateOfDocumentId) {
      await this.db
        .update(documents)
        .set({ status: 'SUPERSEDED', supersededByDocumentId: doc.id })
        .where(
          and(eq(documents.id, job.regenerateOfDocumentId), eq(documents.tenantId, job.tenantId)),
        );
    }

    // Compatibility mirror for Phase 7 policy_documents UI
    if (
      job.sourceType === 'POLICY' &&
      job.sourceVersionId &&
      (job.documentTypeCode === 'POLICY_SCHEDULE' || job.documentTypeCode === 'POLICY_CERTIFICATE')
    ) {
      try {
        await this.db.insert(policyDocuments).values({
          tenantId: job.tenantId,
          policyId: job.sourceId,
          policyVersionId: job.sourceVersionId,
          documentType: job.documentTypeCode,
          documentNumber,
          storageKey: stored.storageKey,
          contentType: stored.contentType,
          checksum: stored.checksum,
          fileName: stored.fileName,
          metadata: { documentId: doc.id, fromDocumentEngine: true },
          generatedBy: job.requestedBy,
        });
      } catch {
        // Best-effort when policy FKs are unavailable (tests / orphan sources).
      }
    }

    await this.db
      .update(documentGenerationJobs)
      .set({
        status: 'COMPLETED',
        documentId: doc.id,
        processedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
        updatedAt: new Date(),
      })
      .where(and(eq(documentGenerationJobs.id, job.id), eq(documentGenerationJobs.tenantId, job.tenantId)));

    await this.audit.write({
      action: 'GENERATE',
      resourceType: 'DOCUMENT',
      resourceId: doc.id,
      result: 'SUCCESS',
      tenantId: job.tenantId,
      actorUserId: job.requestedBy,
      metadata: {
        checksum: stored.checksum,
        templateVersionId: version.id,
        locale,
      },
    });

    if (this.notifications) {
      try {
        await this.notifications.publishInternal({
          tenantId: job.tenantId,
          eventCode: 'DOCUMENT_GENERATED',
          resourceType: job.sourceType,
          resourceId: job.sourceId,
          idempotencyKey: `DOCUMENT_GENERATED:${doc.id}`,
          createdBy: job.requestedBy,
          context: {
            ownerUserId: job.requestedBy,
            recipientUserId: job.requestedBy,
            document: {
              id: doc.id,
              documentNumber,
              typeCode: job.documentTypeCode,
            },
            notification: {
              title: 'Document generated',
              message: `${job.documentTypeCode} ${documentNumber} is ready`,
              eventCode: 'DOCUMENT_GENERATED',
            },
            action: { label: 'View documents', routeKey: 'document.detail' },
            route: { key: 'document.detail', params: { resourceId: doc.id } },
          },
        });
      } catch {
        // best-effort
      }
    }

    return doc;
  }

  // ── Internals ─────────────────────────────────────────────

  private async transitionVersion(
    templateId: string,
    versionId: string,
    to: ConfigStatus,
    action: string,
  ) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireTemplate(tenantId, templateId);
    const version = await this.requireVersion(tenantId, templateId, versionId);
    if (isPublishedLocked(version.status as ConfigStatus) && to !== 'PUBLISHED') {
      throw new AppError('CONFIGURATION_IMMUTABLE', 'Version is locked', 409);
    }
    assertConfigStatusTransition(version.status as ConfigStatus, to);
    if (to === 'VALIDATED') {
      const validation = validateTemplateContent({
        bodyHtml: version.bodyHtml,
        headerHtml: version.headerHtml,
        footerHtml: version.footerHtml,
        css: version.css,
      });
      if (!validation.valid) {
        throw new AppError('VALIDATION_INVALID', 'Template validation failed', 400, {
          details: validation.errors,
        });
      }
    }
    const [updated] = await this.db
      .update(documentTemplateVersions)
      .set({ status: to, updatedBy: userId, updatedAt: new Date() })
      .where(
        and(eq(documentTemplateVersions.id, versionId), eq(documentTemplateVersions.tenantId, tenantId)),
      )
      .returning();
    await this.audit.write({
      action,
      resourceType: 'DOCUMENT_TEMPLATE_VERSION',
      resourceId: versionId,
      result: 'SUCCESS',
      metadata: { to },
    });
    return { version: updated };
  }

  private async requireTemplate(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(documentTemplates)
      .where(and(eq(documentTemplates.id, id), eq(documentTemplates.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Document template not found', 404);
    return row;
  }

  private async requireVersion(tenantId: string, templateId: string, versionId: string) {
    const [row] = await this.db
      .select()
      .from(documentTemplateVersions)
      .where(
        and(
          eq(documentTemplateVersions.id, versionId),
          eq(documentTemplateVersions.templateId, templateId),
          eq(documentTemplateVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Document template version not found', 404);
    return row;
  }

  private async resolveTemplateVersion(args: {
    tenantId: string;
    documentTypeCode: string;
    locale?: string | null;
    templateVersionId?: string | null;
    productId?: string | null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db: any;
  }) {
    if (args.templateVersionId) {
      const [v] = await args.db
        .select()
        .from(documentTemplateVersions)
        .where(
          and(
            eq(documentTemplateVersions.id, args.templateVersionId),
            eq(documentTemplateVersions.tenantId, args.tenantId),
          ),
        )
        .limit(1);
      return v ?? null;
    }

    const assignments = await args.db
      .select()
      .from(documentTemplateAssignments)
      .where(
        and(
          eq(documentTemplateAssignments.tenantId, args.tenantId),
          eq(documentTemplateAssignments.documentTypeCode, args.documentTypeCode),
          eq(documentTemplateAssignments.status, 'ACTIVE'),
        ),
      )
      .orderBy(asc(documentTemplateAssignments.priority));

    let templateId: string | null = null;
    for (const a of assignments) {
      if (args.productId && a.productId && a.productId !== args.productId) continue;
      if (args.locale && a.locale && a.locale !== args.locale) continue;
      templateId = a.templateId;
      break;
    }

    if (!templateId) {
      const [tmpl] = await args.db
        .select()
        .from(documentTemplates)
        .where(
          and(
            eq(documentTemplates.tenantId, args.tenantId),
            eq(documentTemplates.documentTypeCode, args.documentTypeCode),
            eq(documentTemplates.status, 'PUBLISHED'),
          ),
        )
        .limit(1);
      templateId = tmpl?.id ?? null;
    }
    if (!templateId) return null;

    const [version] = await args.db
      .select()
      .from(documentTemplateVersions)
      .where(
        and(
          eq(documentTemplateVersions.templateId, templateId),
          eq(documentTemplateVersions.tenantId, args.tenantId),
          eq(documentTemplateVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(documentTemplateVersions.versionNumber))
      .limit(1);
    return version ?? null;
  }

  private async buildSourceContextSnapshot(args: {
    tenantId: string;
    dto: GenerateDocumentDto;
    locale: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db: any;
  }) {
    const [tenant] = await args.db.select().from(tenants).where(eq(tenants.id, args.tenantId)).limit(1);
    const [exp] = await args.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, args.tenantId))
      .limit(1);
    const theme = (exp?.theme ?? {}) as Record<string, unknown>;
    const colors = (theme.colors ?? {}) as Record<string, unknown>;
    const branding = (theme.branding ?? {}) as Record<string, unknown>;
    const brand = {
      companyName: String(theme.companyName ?? tenant?.name ?? ''),
      logoUrl: String(theme.logoUrl ?? branding.logoUrl ?? ''),
      primaryColor: String(theme.primaryColor ?? colors.primary ?? '#0f766e'),
      secondaryColor: String(theme.secondaryColor ?? colors.secondary ?? '#134e4a'),
      address: String(theme.address ?? ''),
      contact: String(theme.contactEmail ?? theme.contact ?? ''),
      footer: String(theme.footerText ?? theme.footer ?? ''),
    };

    const base = {
      tenant: { id: tenant?.id, code: tenant?.code, name: tenant?.name },
      brand,
      locale: args.locale,
    };

    if (args.dto.sourceType === 'POLICY') {
      const [policy] = await args.db
        .select()
        .from(policies)
        .where(and(eq(policies.id, args.dto.sourceId), eq(policies.tenantId, args.tenantId)))
        .limit(1);
      if (!policy) throw new AppError('NOT_FOUND', 'Policy not found', 404);
      const versionId = args.dto.sourceVersionId;
      let version = null as typeof policyVersions.$inferSelect | null;
      if (versionId) {
        const [v] = await args.db
          .select()
          .from(policyVersions)
          .where(
            and(
              eq(policyVersions.id, versionId),
              eq(policyVersions.policyId, policy.id),
              eq(policyVersions.tenantId, args.tenantId),
            ),
          )
          .limit(1);
        version = v ?? null;
      }
      const snap = (version?.snapshot ?? policy.snapshot ?? {}) as Record<string, unknown>;
      const product = (snap.product as { name?: string; code?: string }) ?? {};
      const risks = Array.isArray(snap.risks) ? (snap.risks as Array<Record<string, unknown>>) : [];
      const covers = Array.isArray(snap.covers) ? (snap.covers as Array<Record<string, unknown>>) : [];
      return {
        ...base,
        policy: {
          policyNumber: policy.policyNumber,
          productName: product.name ?? policy.productId,
          productCode: product.code ?? '',
          effectiveFrom: policy.effectiveFrom?.toISOString?.() ?? String(policy.effectiveFrom),
          effectiveTo: policy.effectiveTo ? String(policy.effectiveTo) : null,
          status: policy.status,
          currencyCode: policy.currencyCode,
        },
        customer: {
          name: policy.customerDisplayName ?? '',
          address: '',
          phone: '',
        },
        producer: {
          name: String((policy.producerSnapshot as { name?: string })?.name ?? ''),
          code: policy.producerCode ?? '',
        },
        premium: {
          base: policy.totalPremium,
          tax: policy.totalTax,
          fees: policy.totalFees,
          total: policy.totalPayable,
        },
        risksSummary: risks
          .map((r, i) => `${i + 1}. ${String(r.displayName ?? r.riskTypeCode ?? 'risk')}`)
          .join('\n'),
        coversSummary: covers
          .filter((c) => c.selected !== false)
          .map((c) => String(c.coverCode ?? ''))
          .filter(Boolean)
          .join(', '),
      };
    }

    if (args.dto.sourceType === 'CLAIM' || args.dto.sourceType === 'SETTLEMENT') {
      if (args.dto.sourceType === 'CLAIM') {
        const [claim] = await args.db
          .select()
          .from(claims)
          .where(and(eq(claims.id, args.dto.sourceId), eq(claims.tenantId, args.tenantId)))
          .limit(1);
        if (!claim) throw new AppError('NOT_FOUND', 'Claim not found', 404);
        return {
          ...base,
          claim: {
            claimNumber: claim.claimNumber,
            status: claim.status,
            lossDate: claim.lossDate ? String(claim.lossDate) : '',
            estimatedLoss: claim.estimatedLoss ?? '',
          },
          policy: {
            policyNumber: '',
            productName: claim.productCode ?? '',
            productCode: claim.productCode ?? '',
            effectiveFrom: '',
            effectiveTo: null,
            status: '',
            currencyCode: claim.currencyCode ?? 'USD',
          },
          customer: { name: claim.claimantDisplayName ?? '', address: '', phone: '' },
          premium: { base: '0', tax: '0', fees: '0', total: '0' },
        };
      }
      const [settlement] = await args.db
        .select()
        .from(settlementVersions)
        .where(
          and(
            eq(settlementVersions.id, args.dto.sourceId),
            eq(settlementVersions.tenantId, args.tenantId),
          ),
        )
        .limit(1);
      if (!settlement) throw new AppError('NOT_FOUND', 'Settlement not found', 404);
      const [claim] = await args.db
        .select()
        .from(claims)
        .where(and(eq(claims.id, settlement.claimId), eq(claims.tenantId, args.tenantId)))
        .limit(1);
      return {
        ...base,
        claim: {
          claimNumber: claim?.claimNumber ?? '',
          status: claim?.status ?? '',
          lossDate: claim?.lossDate ? String(claim.lossDate) : '',
          estimatedLoss: claim?.estimatedLoss ?? '',
        },
        settlement: {
          amount: settlement.approvedAmount ?? '',
          status: settlement.status,
          currencyCode: settlement.currencyCode ?? 'USD',
        },
        policy: {
          policyNumber: '',
          productName: claim?.productCode ?? '',
          productCode: claim?.productCode ?? '',
          effectiveFrom: '',
          effectiveTo: null,
          status: '',
          currencyCode: settlement.currencyCode ?? 'USD',
        },
        customer: { name: claim?.claimantDisplayName ?? '', address: '', phone: '' },
        premium: { base: '0', tax: '0', fees: '0', total: '0' },
      };
    }

    return base;
  }

  private async allocateDocumentNumber(tenantId: string, documentTypeCode: string): Promise<string> {
    const year = new Date().getFullYear();
    return this.db.transaction(async (tx) => {
      let [seq] = await tx
        .select()
        .from(documentNumberSequences)
        .where(
          and(
            eq(documentNumberSequences.tenantId, tenantId),
            eq(documentNumberSequences.documentTypeCode, documentTypeCode),
          ),
        )
        .for('update')
        .limit(1);
      if (!seq) {
        const [created] = await tx
          .insert(documentNumberSequences)
          .values({
            tenantId,
            documentTypeCode,
            prefix: documentTypeCode.slice(0, 3).toUpperCase(),
            includeYear: true,
            padding: 6,
            lastSequence: 0,
            yearKey: year,
          })
          .returning();
        seq = created!;
        [seq] = await tx
          .select()
          .from(documentNumberSequences)
          .where(eq(documentNumberSequences.id, seq.id))
          .for('update')
          .limit(1);
      }
      let next = seq!.lastSequence + 1;
      let yearKey = seq!.yearKey ?? year;
      if (seq!.includeYear && yearKey !== year) {
        next = 1;
        yearKey = year;
      }
      await tx
        .update(documentNumberSequences)
        .set({ lastSequence: next, yearKey, updatedAt: new Date() })
        .where(
          and(eq(documentNumberSequences.id, seq!.id), eq(documentNumberSequences.tenantId, tenantId)),
        );
      const padded = String(next).padStart(seq!.padding, '0');
      return seq!.includeYear
        ? `${seq!.prefix}-${yearKey}-${padded}`
        : `${seq!.prefix}-${padded}`;
    });
  }
}
