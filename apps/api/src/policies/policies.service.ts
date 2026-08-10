import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import {
  LocalDevelopmentStorage,
  type DocumentStorage,
} from '@insuranex/document-engine';
import {
  buildIssuanceKey,
  buildPolicyIssuanceSnapshot,
  evaluateIssuanceEligibility,
  formatPolicyNumber,
} from '@insuranex/policy-engine';
import { assertQuoteStatusTransition } from '@insuranex/quote-engine';
import {
  insuranceProducts,
  policies,
  policyCovers,
  policyDocuments,
  policyNumberSequences,
  policyParties,
  policyPremiumComponents,
  policyRisks,
  policyVersions,
  producers,
  quotes,
  quoteVersions,
  users,
  type Database,
} from '@insuranex/database';
import { decimalIsNonZero } from '@insuranex/rating-engine';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import path from 'node:path';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { assertTenantCanTransact } from '../common/tenant-lifecycle';
import { CommissionService } from '../commission/commission.service';
import { DATABASE } from '../database/database.tokens';
import { DocumentsService } from '../documents/documents.service';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReinsuranceService } from '../reinsurance/reinsurance.service';
import { QuotesService } from '../quotes/quotes.service';
import type { GenerateDocumentDto, IssueFromQuoteDto } from './policies.dto';

function notFound(message = 'Policy not found'): never {
  throw new AppError('NOT_FOUND', message, 404);
}

@Injectable()
export class PoliciesService {
  private readonly storage: DocumentStorage;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly quotesService: QuotesService,
    @Inject(forwardRef(() => ReinsuranceService)) private readonly reinsurance: ReinsuranceService,
    private readonly finance: FinanceService,
    private readonly commission: CommissionService,
    private readonly documentsService: DocumentsService,
    @Optional()
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications?: NotificationsService,
  ) {
    const root =
      process.env.DOCUMENT_STORAGE_ROOT ??
      path.resolve(process.cwd(), '../../.local/document-storage');
    this.storage = new LocalDevelopmentStorage(root);
  }

  async listPolicies(query?: {
    q?: string;
    status?: string;
    productId?: string;
    page?: string | number;
    pageSize?: string | number;
  }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(policies.tenantId, tenantId)];
    if (query?.status) filters.push(eq(policies.status, query.status as typeof policies.$inferSelect.status));
    if (query?.productId) filters.push(eq(policies.productId, query.productId));

    const where = and(...filters);
    if (query?.q?.trim()) {
      const needle = query.q.trim().toLowerCase();
      const all = await this.db
        .select()
        .from(policies)
        .where(where)
        .orderBy(desc(policies.createdAt));
      const items = all.filter(
        (p) =>
          p.policyNumber?.toLowerCase().includes(needle) ||
          (p.customerDisplayName ?? '').toLowerCase().includes(needle),
      );
      return {
        items: items.slice(offset, offset + pageSize),
        meta: buildPageMeta(page, pageSize, items.length),
      };
    }

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(policies)
      .where(where);
    const pageItems = await this.db
      .select()
      .from(policies)
      .where(where)
      .orderBy(desc(policies.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items: pageItems, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getPolicy(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const policy = await this.findPolicy(tenantId, id);
    return this.assemblePolicy(tenantId, policy);
  }

  async listRisks(id: string) {
    const assembled = await this.getPolicy(id);
    return { items: assembled.risks };
  }

  async listCovers(id: string) {
    const assembled = await this.getPolicy(id);
    return { items: assembled.covers };
  }

  async listDocuments(id: string) {
    const assembled = await this.getPolicy(id);
    return { items: assembled.documents };
  }

  async issueFromQuote(quoteId: string, dto: IssueFromQuoteDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await assertTenantCanTransact(this.db, tenantId);

    await this.audit.write({
      action: 'ISSUE_REQUESTED',
      resourceType: 'POLICY',
      resourceId: null,
      result: 'SUCCESS',
      metadata: { quoteId },
    });

    const assembled = await this.quotesService.getQuote(quoteId);
    const quote = assembled.quote;
    const version = assembled.currentVersion;
    const issuanceKey = buildIssuanceKey(quote.id, version.id);

    const existing = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.tenantId, tenantId), eq(policies.issuanceKey, issuanceKey)))
      .limit(1);
    if (existing[0]) {
      await this.audit.write({
        action: 'ISSUE',
        resourceType: 'POLICY',
        resourceId: existing[0].id,
        result: 'SUCCESS',
        metadata: { idempotent: true, quoteId, issuanceKey },
      });
      return this.getPolicy(existing[0].id);
    }

    const pendingApprovals = assembled.approvals.filter((a) => a.status === 'PENDING').length;
    const mandatoryMissing = assembled.covers.filter((c) => c.mandatory && !c.selected).length;
    const selectedCovers = assembled.covers.filter((c) => c.selected);
    const hasPremium =
      decimalIsNonZero(quote.totalPayable, quote.currencyCode) ||
      assembled.premiumComponents.some(
        (c) => c.componentType !== 'TOTAL' && decimalIsNonZero(c.amount, c.currencyCode || quote.currencyCode),
      );

    const eligibility = evaluateIssuanceEligibility({
      quoteStatus: quote.status,
      quoteExpiryDate: quote.expiryDate,
      customerDisplayName: quote.customerDisplayName,
      productVersionId: quote.productVersionId,
      risksCount: assembled.risks.length,
      selectedCoversCount: selectedCovers.length,
      mandatoryCoversMissing: mandatoryMissing,
      hasPremium,
      pendingApprovals,
    });
    if (eligibility.length) {
      throw new AppError('VALIDATION_FAILED', 'Quote is not eligible for policy issuance', 400, {
        issues: eligibility,
      });
    }

    assertQuoteStatusTransition(quote.status as 'APPROVED', 'CONVERTED');

    const effectiveFrom = dto.effectiveFrom
      ? new Date(dto.effectiveFrom)
      : quote.effectiveDate
        ? new Date(quote.effectiveDate)
        : new Date();
    const effectiveTo = dto.effectiveTo
      ? new Date(dto.effectiveTo)
      : quote.expiryDate
        ? new Date(quote.expiryDate)
        : null;
    const issuedAt = new Date();

    const snapshot = buildPolicyIssuanceSnapshot({
      issuedAt,
      currencyCode: quote.currencyCode,
      effectiveFrom,
      effectiveTo,
      quote: {
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        versionId: version.id,
        versionNumber: version.versionNumber,
        status: quote.status,
      },
      customer: {
        id: quote.customerId,
        displayName: quote.customerDisplayName,
        partyType: quote.customerPartyType,
      },
      product: {
        id: quote.productId,
        code: assembled.product?.code,
        nameKey: assembled.product?.nameKey,
        versionId: quote.productVersionId,
      },
      quoteConfigSnapshot: quote.configSnapshot as Record<string, unknown>,
      inputSnapshot: (version.inputSnapshot ?? {}) as Record<string, unknown>,
      calculationTrace: (version.calculationTrace ?? {}) as Record<string, unknown>,
      ruleResult: (version.ruleResult ?? {}) as Record<string, unknown>,
      risks: assembled.risks.map((r) => ({
        riskTypeCode: r.riskTypeCode,
        sequence: r.sequence,
        displayName: r.displayName,
        fieldValues: r.fieldValues,
      })),
      covers: assembled.covers.map((c) => ({
        coverCode: c.coverCode,
        selected: c.selected,
        mandatory: c.mandatory,
        assignmentKind: c.assignmentKind,
        limitAmount: c.limitAmount,
        deductibleAmount: c.deductibleAmount,
      })),
      premiumComponents: assembled.premiumComponents.map((c) => ({
        componentType: c.componentType,
        code: c.code,
        nameKey: c.nameKey,
        amount: c.amount,
        currencyCode: c.currencyCode,
        displayOrder: c.displayOrder,
      })),
      totals: {
        totalPremium: String(quote.totalPremium),
        totalTax: String(quote.totalTax),
        totalFees: String(quote.totalFees),
        totalPayable: String(quote.totalPayable),
      },
    });

    let policyId: string;
    try {
      policyId = await this.db.transaction(async (tx) => {
        const policyNumber = await this.allocatePolicyNumber(tx, tenantId);

        let producerCode: string | null = null;
        let producerSnapshot: Record<string, unknown> = {
          producerId: quote.producerId ?? null,
          channel: quote.channel,
          distributionChannelCode: quote.distributionChannelCode ?? quote.channel ?? 'DIRECT',
          capturedAt: issuedAt.toISOString(),
        };
        if (quote.producerId) {
          const [prod] = await tx
            .select()
            .from(producers)
            .where(eq(producers.id, quote.producerId))
            .limit(1);
          if (prod) {
            producerCode = prod.producerCode;
            producerSnapshot = {
              producerId: prod.id,
              producerCode: prod.producerCode,
              producerType: prod.producerType,
              name: prod.name,
              channel: quote.channel,
              distributionChannelCode:
                quote.distributionChannelCode ?? quote.channel ?? 'DIRECT',
              capturedAt: issuedAt.toISOString(),
            };
          }
        }

        const [policy] = await tx
          .insert(policies)
          .values({
            tenantId,
            policyNumber,
            currentVersionNumber: 1,
            quoteId: quote.id,
            quoteVersionId: version.id,
            issuanceKey,
            customerId: quote.customerId,
            customerDisplayName: quote.customerDisplayName,
            lobId: quote.lobId,
            productId: quote.productId,
            productVersionId: quote.productVersionId,
            subClassId: quote.subClassId,
            currencyCode: quote.currencyCode,
            status: 'ISSUED',
            effectiveFrom,
            effectiveTo,
            issuedAt,
            issuedBy: userId,
            totalPremium: String(quote.totalPremium),
            totalTax: String(quote.totalTax),
            totalFees: String(quote.totalFees),
            totalPayable: String(quote.totalPayable),
            producerId: quote.producerId ?? null,
            servicingProducerId: quote.servicingProducerId ?? null,
            distributionChannelCode:
              quote.distributionChannelCode ?? quote.channel ?? 'DIRECT',
            producerCode,
            producerSnapshot,
            snapshot: snapshot as unknown as Record<string, unknown>,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();

        if (!policy) throw new AppError('INTERNAL', 'Failed to create policy', 500);

        const [policyVersion] = await tx
          .insert(policyVersions)
          .values({
            tenantId,
            policyId: policy.id,
            versionNumber: 1,
            status: 'ISSUED',
            quoteVersionId: version.id,
            productVersionId: quote.productVersionId,
            snapshot: snapshot as unknown as Record<string, unknown>,
            totalPremium: String(quote.totalPremium),
            totalTax: String(quote.totalTax),
            totalFees: String(quote.totalFees),
            totalPayable: String(quote.totalPayable),
            effectiveFrom,
            effectiveTo,
            issuedAt,
            issuedBy: userId,
          })
          .returning();

        if (!policyVersion) throw new AppError('INTERNAL', 'Failed to create policy version', 500);

        await tx.insert(policyParties).values({
          tenantId,
          policyId: policy.id,
          policyVersionId: policyVersion.id,
          customerId: quote.customerId,
          role: 'POLICYHOLDER',
          displayName: quote.customerDisplayName,
          partySnapshot: {
            partyType: quote.customerPartyType,
            displayName: quote.customerDisplayName,
          },
        });

        const riskIdBySeq = new Map<number, string>();
        for (const risk of assembled.risks) {
          const [row] = await tx
            .insert(policyRisks)
            .values({
              tenantId,
              policyId: policy.id,
              policyVersionId: policyVersion.id,
              riskTypeCode: risk.riskTypeCode,
              riskReference: `${risk.riskTypeCode}-${risk.sequence}`,
              sequence: risk.sequence,
              displayName: risk.displayName || risk.riskTypeCode,
              fieldValues: (risk.fieldValues ?? {}) as Record<string, unknown>,
              riskSnapshot: {
                riskTypeCode: risk.riskTypeCode,
                sequence: risk.sequence,
                fieldValues: risk.fieldValues,
              },
            })
            .returning();
          if (row) riskIdBySeq.set(risk.sequence, row.id);
        }

        if (assembled.covers.length) {
          await tx.insert(policyCovers).values(
            assembled.covers.map((c) => ({
              tenantId,
              policyId: policy.id,
              policyVersionId: policyVersion.id,
              policyRiskId: riskIdBySeq.get(1) ?? null,
              coverCode: c.coverCode,
              assignmentKind: c.assignmentKind,
              selected: c.selected,
              mandatory: c.mandatory,
              limitAmount: c.limitAmount,
              deductibleAmount: c.deductibleAmount,
              excessAmount: c.excessAmount,
              sublimitAmount: c.sublimitAmount,
              premiumAmount: null,
              coverSnapshot: {
                coverCode: c.coverCode,
                assignmentKind: c.assignmentKind,
                selected: c.selected,
                mandatory: c.mandatory,
              },
            })),
          );
        }

        if (assembled.premiumComponents.length) {
          await tx.insert(policyPremiumComponents).values(
            assembled.premiumComponents.map((c) => ({
              tenantId,
              policyId: policy.id,
              policyVersionId: policyVersion.id,
              componentType: c.componentType,
              code: c.code,
              nameKey: c.nameKey,
              amount: String(c.amount),
              currencyCode: c.currencyCode,
              displayOrder: c.displayOrder,
              metadata: (c.metadata ?? {}) as Record<string, unknown>,
            })),
          );
        }

        await tx
          .update(quotes)
          .set({ status: 'CONVERTED', updatedBy: userId, updatedAt: new Date() })
          .where(and(eq(quotes.id, quote.id), eq(quotes.tenantId, tenantId)));
        await tx
          .update(quoteVersions)
          .set({ status: 'CONVERTED' })
          .where(and(eq(quoteVersions.id, version.id), eq(quoteVersions.tenantId, tenantId)));

        // Phase 14 — durable PREMIUM_WRITTEN outbox event (same TX as issuance)
        await this.finance.enqueueEventInternal({
          tenantId,
          userId,
          db: tx,
          dto: {
            eventType: 'PREMIUM_WRITTEN',
            sourceModule: 'POLICY',
            sourceId: policy.id,
            currencyCode: quote.currencyCode,
            amount: String(quote.totalPremium ?? '0'),
            tax: String(quote.totalTax ?? '0'),
            fee: String(quote.totalFees ?? '0'),
            idempotencyKey: `PREMIUM_WRITTEN:POLICY:${policy.id}`,
            metadata: {
              policyNumber: policy.policyNumber,
              productId: quote.productId,
              product: assembled.product?.code ?? null,
              policyId: policy.id,
              customerId: quote.customerId,
              aggregateType: 'POLICY',
              aggregateId: policy.id,
            },
          },
        });

        return policy.id;
      });
    } catch (err) {
      // Concurrent duplicate issuance — return existing
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        const [again] = await this.db
          .select()
          .from(policies)
          .where(and(eq(policies.tenantId, tenantId), eq(policies.issuanceKey, issuanceKey)))
          .limit(1);
        if (again) return this.getPolicy(again.id);
      }
      throw err;
    }

    if (dto.generateDocuments !== false) {
      await this.generateDocument(policyId, { documentType: 'POLICY_SCHEDULE' });
      await this.generateDocument(policyId, { documentType: 'POLICY_CERTIFICATE' });
    }

    try {
      const assembled = await this.getPolicy(policyId);
      const [version] = await this.db
        .select({ id: policyVersions.id })
        .from(policyVersions)
        .where(
          and(
            eq(policyVersions.policyId, policyId),
            eq(policyVersions.versionNumber, assembled.policy.currentVersionNumber),
          ),
        )
        .limit(1);
      if (version) {
        await this.reinsurance.allocateAfterPolicyVersionChange(policyId, version.id);
      }
    } catch {
      // reinsurance allocation foundation — best-effort after issuance
    }

    // Phase 13/14 — commission earned (commission TX includes durable finance enqueue)
    try {
      await this.commission.calculateInternal({
        tenantId,
        userId,
        dto: {
          policyId,
          sourceEvent: 'POLICY_ISSUED',
          transactionType: 'EARNED',
          autoPostFinance: true,
        },
      });
    } catch {
      // commission calculation is best-effort after issuance (finance for commission is atomic with commission TX)
    }

    await this.audit.write({
      action: 'ISSUE',
      resourceType: 'POLICY',
      resourceId: policyId,
      result: 'SUCCESS',
      metadata: { quoteId, issuanceKey },
    });
    await this.audit.write({
      action: 'CONVERT',
      resourceType: 'QUOTE',
      resourceId: quoteId,
      result: 'SUCCESS',
      metadata: { policyId },
    });

    // Phase 18 — POLICY_ISSUED notification
    if (this.notifications) {
      try {
        const issued = await this.getPolicy(policyId);
        let ownerEmail: string | undefined;
        if (issued.policy.createdBy) {
          const [u] = await this.db
            .select({ email: users.email })
            .from(users)
            .where(eq(users.id, issued.policy.createdBy))
            .limit(1);
          ownerEmail = u?.email;
        }
        await this.notifications.publishInternal({
          tenantId,
          eventCode: 'POLICY_ISSUED',
          resourceType: 'POLICY',
          resourceId: policyId,
          idempotencyKey: `POLICY_ISSUED:${policyId}:v${issued.policy.currentVersionNumber}`,
          createdBy: userId,
          context: {
            ownerUserId: issued.policy.createdBy ?? userId,
            ownerUserEmail: ownerEmail,
            customerEmail: ownerEmail,
            recipientUserId: issued.policy.createdBy ?? userId,
            policy: {
              policyNumber: issued.policy.policyNumber,
              status: issued.policy.status,
              premium: issued.currentVersion?.totalPayable ?? '0',
              currencyCode: issued.policy.currencyCode,
              startDate: issued.policy.effectiveFrom,
              endDate: issued.policy.effectiveTo,
            },
            customer: { name: issued.policy.customerDisplayName },
            notification: {
              title: 'Policy issued',
              message: `Policy ${issued.policy.policyNumber} has been issued`,
              eventCode: 'POLICY_ISSUED',
            },
            action: { label: 'View policy', routeKey: 'policy.detail' },
            route: { key: 'policy.detail', params: { resourceId: policyId } },
          },
        });
      } catch {
        // best-effort
      }
    }

    return this.getPolicy(policyId);
  }

  async generateDocument(policyId: string, dto: GenerateDocumentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const assembled = await this.getPolicy(policyId);
    const policy = assembled.policy;
    const version = assembled.currentVersion;
    const sync = process.env.DOCUMENT_GENERATION_SYNC !== 'false';

    const result = await this.documentsService.enqueueGeneration({
      tenantId,
      userId,
      dto: {
        documentTypeCode: dto.documentType,
        sourceType: 'POLICY',
        sourceId: policy.id,
        sourceVersionId: version.id,
        productId: policy.productId,
        sync,
      },
    });

    if (result.document) {
      const [compat] = await this.db
        .select()
        .from(policyDocuments)
        .where(
          and(
            eq(policyDocuments.tenantId, tenantId),
            eq(policyDocuments.policyId, policy.id),
            eq(policyDocuments.policyVersionId, version.id),
          ),
        )
        .orderBy(desc(policyDocuments.generatedAt))
        .limit(1);
      return compat ?? result.document;
    }

    return { job: result.job, pending: true };
  }

  async getDocumentContent(policyId: string, documentId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findPolicy(tenantId, policyId);
    const [doc] = await this.db
      .select()
      .from(policyDocuments)
      .where(
        and(
          eq(policyDocuments.id, documentId),
          eq(policyDocuments.policyId, policyId),
          eq(policyDocuments.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!doc) notFound('Document not found');
    const body = await this.storage.read(doc.storageKey);
    return { document: doc, body: body.toString('utf8') };
  }

  // ─── internals ────────────────────────────────────────────────────────────

  private async assemblePolicy(tenantId: string, policy: typeof policies.$inferSelect) {
    const [version] = await this.db
      .select()
      .from(policyVersions)
      .where(
        and(
          eq(policyVersions.policyId, policy.id),
          eq(policyVersions.tenantId, tenantId),
          eq(policyVersions.versionNumber, policy.currentVersionNumber),
        ),
      )
      .limit(1);
    if (!version) notFound('Policy version not found');

    const [risks, covers, premiumComponents, parties, documents, product, quote] = await Promise.all([
      this.db
        .select()
        .from(policyRisks)
        .where(eq(policyRisks.policyVersionId, version.id))
        .orderBy(asc(policyRisks.sequence)),
      this.db.select().from(policyCovers).where(eq(policyCovers.policyVersionId, version.id)),
      this.db
        .select()
        .from(policyPremiumComponents)
        .where(eq(policyPremiumComponents.policyVersionId, version.id))
        .orderBy(asc(policyPremiumComponents.displayOrder)),
      this.db.select().from(policyParties).where(eq(policyParties.policyVersionId, version.id)),
      this.db
        .select()
        .from(policyDocuments)
        .where(and(eq(policyDocuments.policyId, policy.id), eq(policyDocuments.tenantId, tenantId)))
        .orderBy(desc(policyDocuments.generatedAt)),
      this.db
        .select()
        .from(insuranceProducts)
        .where(and(eq(insuranceProducts.id, policy.productId), eq(insuranceProducts.tenantId, tenantId)))
        .limit(1),
      this.db
        .select()
        .from(quotes)
        .where(and(eq(quotes.id, policy.quoteId), eq(quotes.tenantId, tenantId)))
        .limit(1),
    ]);

    return {
      policy,
      product: product[0] ?? null,
      quote: quote[0] ?? null,
      currentVersion: version,
      risks,
      covers,
      premiumComponents,
      parties,
      documents,
    };
  }

  private async findPolicy(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.id, id), eq(policies.tenantId, tenantId)))
      .limit(1);
    if (!row) notFound();
    return row;
  }

  private async allocatePolicyNumber(
    tx: { select: Database['select']; insert: Database['insert']; update: Database['update'] },
    tenantId: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    let [seq] = await tx
      .select()
      .from(policyNumberSequences)
      .where(eq(policyNumberSequences.tenantId, tenantId))
      .for('update')
      .limit(1);

    if (!seq) {
      const [created] = await tx
        .insert(policyNumberSequences)
        .values({
          tenantId,
          prefix: 'POL',
          includeYear: true,
          padding: 6,
          lastSequence: 0,
          yearKey: year,
        })
        .returning();
      seq = created!;
      [seq] = await tx
        .select()
        .from(policyNumberSequences)
        .where(eq(policyNumberSequences.id, seq.id))
        .for('update')
        .limit(1);
    }

    let next = seq!.lastSequence + 1;
    let yearKey = seq!.yearKey;
    if (seq!.includeYear && seq!.yearKey !== year) {
      next = 1;
      yearKey = year;
    }

    await tx
      .update(policyNumberSequences)
      .set({ lastSequence: next, yearKey, updatedAt: new Date() })
      .where(and(eq(policyNumberSequences.id, seq!.id), eq(policyNumberSequences.tenantId, tenantId)));

    return formatPolicyNumber(
      {
        prefix: seq!.prefix,
        includeYear: seq!.includeYear,
        padding: seq!.padding,
        lastSequence: next,
        yearKey,
        channelCode: seq!.channelCode,
      },
      next,
      year,
    );
  }
}
