import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import type { ProductSnapshot } from '@insuranex/product-engine';
import {
  assertQuoteStatusTransition,
  buildQuoteConfigSnapshot,
  canTransitionQuoteStatus,
  formatQuoteNumber,
  mapRuleOutcomeToQuoteStatus,
  resolveQuoteRuntimeFields,
  resolveSumInsured,
  validateQuoteInputs,
  type QuoteConfigSnapshot,
  type QuoteStatus,
} from '@insuranex/quote-engine';
import { calculatePremium, type PricingConfig } from '@insuranex/rating-engine';
import { evaluateRules, type BusinessRuleDefinition } from '@insuranex/rule-engine';
import {
  businessRules,
  configurationItems,
  configurationVersions,
  customers,
  fieldDefinitions,
  insuranceProducts,
  quoteApprovals,
  quoteCovers,
  quoteFieldValues,
  quoteNumberSequences,
  quotePremiumComponents,
  quoteRisks,
  quoteRuleResults,
  quotes,
  quoteVersions,
  users,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { assertTenantCanTransact } from '../common/tenant-lifecycle';
import { DATABASE } from '../database/database.tokens';
import { InsuranceService } from '../insurance/insurance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WorkflowsService } from '../workflows/workflows.service';
import type { ApproveDeclineDto, CreateQuoteDto, UpdateQuoteDto } from './quotes.dto';

function notFound(message = 'Quote not found'): never {
  throw new AppError('NOT_FOUND', message, 404);
}

@Injectable()
export class QuotesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly insurance: InsuranceService,
    @Optional()
    @Inject(forwardRef(() => WorkflowsService))
    private readonly workflows?: WorkflowsService,
    @Optional()
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications?: NotificationsService,
  ) {}

  async listQuotes(query?: { page?: string | number; pageSize?: string | number }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const where = eq(quotes.tenantId, tenantId);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(quotes)
      .where(where);
    const items = await this.db
      .select()
      .from(quotes)
      .where(where)
      .orderBy(desc(quotes.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getQuote(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const quote = await this.findQuote(tenantId, id);
    return this.assembleQuote(tenantId, quote);
  }

  async getRuntime(productId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, productId);
    const published = await this.requirePublishedVersion(tenantId, product.configurationItemId);
    const snapshot = await this.resolveProductSnapshot(productId, published);
    const fieldMeta = await this.loadFieldMeta(tenantId, snapshot);
    const rules = await this.loadRules(tenantId, snapshot.product.code, snapshot.product.lobCode);

    return {
      product: {
        id: product.id,
        code: product.code,
        nameKey: product.nameKey,
        lobId: product.lobId,
        businessStatus: product.businessStatus,
        supportedCurrencies: product.supportedCurrencies,
        supportedLocales: product.supportedLocales,
      },
      productVersionId: published.id,
      productVersionNumber: published.versionNumber,
      snapshot,
      fields: resolveQuoteRuntimeFields(snapshot, fieldMeta),
      covers: snapshot.covers,
      risks: snapshot.risks,
      subClasses: snapshot.subClasses,
      pricingConfig: (snapshot.product.pricingConfig ?? {}) as PricingConfig,
      rules: rules.map((r) => ({
        code: r.code,
        nameKey: r.nameKey,
        descriptionKey: r.descriptionKey,
        priority: r.priority,
      })),
    };
  }

  async createQuote(dto: CreateQuoteDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await assertTenantCanTransact(this.db, tenantId);
    const product = await this.findProduct(tenantId, dto.productId);
    const published = await this.requirePublishedVersion(tenantId, product.configurationItemId);
    const snapshot = await this.resolveProductSnapshot(product.id, published);
    const currencyCode =
      dto.currencyCode ??
      (Array.isArray(product.supportedCurrencies) && product.supportedCurrencies[0]
        ? String(product.supportedCurrencies[0])
        : 'USD');

    const rules = await this.loadRules(tenantId, snapshot.product.code, snapshot.product.lobCode);
    const configSnapshot = buildQuoteConfigSnapshot({
      productVersionId: published.id,
      productSnapshot: snapshot,
      pricingConfig: (snapshot.product.pricingConfig ?? {}) as PricingConfig,
      rules,
      currencyCode,
    });

    const quoteNumber = await this.nextQuoteNumber(tenantId);
    const primaryRisk = snapshot.risks.find((r) => r.isPrimary) ?? snapshot.risks[0];
    const risks =
      dto.risks?.length
        ? dto.risks
        : primaryRisk
          ? [
              {
                riskTypeCode: primaryRisk.riskTypeCode,
                sequence: 1,
                displayName: primaryRisk.riskTypeCode,
                fieldValues: {},
              },
            ]
          : [];

    const covers =
      dto.covers?.length
        ? dto.covers
        : snapshot.covers.map((c) => ({
            coverCode: c.coverCode,
            selected: c.mandatory || c.defaultSelected,
            limitAmount: null,
            deductibleAmount: null,
            excessAmount: null,
            sublimitAmount: null,
          }));

    const fieldValues = dto.fieldValues ?? {};

    const result = await this.db.transaction(async (tx) => {
      let customerId: string | null = null;
      const [customer] = await tx
        .insert(customers)
        .values({
          tenantId,
          partyType: dto.customer.partyType,
          displayName: dto.customer.displayName,
          email: dto.customer.email ?? null,
          phone: dto.customer.phone ?? null,
          externalRef: dto.customer.externalRef ?? null,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      customerId = customer?.id ?? null;

      const [quote] = await tx
        .insert(quotes)
        .values({
          tenantId,
          quoteNumber,
          customerId,
          customerDisplayName: dto.customer.displayName,
          customerPartyType: dto.customer.partyType,
          lobId: product.lobId,
          productId: product.id,
          productVersionId: published.id,
          subClassId: dto.subClassId ?? null,
          currencyCode,
          status: 'DRAFT',
          channel: dto.channel ?? 'DIRECT',
          producerId: dto.producerId ?? null,
          servicingProducerId: dto.servicingProducerId ?? null,
          distributionChannelCode: dto.distributionChannelCode ?? dto.channel ?? 'DIRECT',
          effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          currentVersionNumber: 1,
          configSnapshot: configSnapshot as unknown as Record<string, unknown>,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();

      if (!quote) throw new AppError('INTERNAL', 'Failed to create quote', 500);

      const [version] = await tx
        .insert(quoteVersions)
        .values({
          tenantId,
          quoteId: quote.id,
          versionNumber: 1,
          status: 'DRAFT',
          productVersionId: published.id,
          inputSnapshot: {
            customer: dto.customer,
            fieldValues,
            risks,
            covers,
          },
          configSnapshot: configSnapshot as unknown as Record<string, unknown>,
          createdBy: userId,
        })
        .returning();

      if (!version) throw new AppError('INTERNAL', 'Failed to create quote version', 500);

      await this.persistVersionChildren(tx, {
        tenantId,
        quoteId: quote.id,
        versionId: version.id,
        risks,
        covers,
        fieldValues,
        snapshot,
      });

      return quote;
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'QUOTE',
      resourceId: result.id,
      result: 'SUCCESS',
      metadata: { quoteNumber, productId: product.id, productVersionId: published.id },
    });

    return this.getQuote(result.id);
  }

  async updateQuote(id: string, dto: UpdateQuoteDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const quote = await this.findQuote(tenantId, id);
    if (!['DRAFT', 'RATED', 'REFERRED'].includes(quote.status)) {
      throw new AppError('CONFLICT', 'Quote cannot be edited in current status', 409);
    }

    const version = await this.currentVersion(tenantId, quote);
    const configSnapshot = quote.configSnapshot as unknown as QuoteConfigSnapshot;
    const snapshot = configSnapshot.productSnapshot;

    const risks = dto.risks ?? (await this.loadRiskInputs(version.id));
    const covers = dto.covers ?? (await this.loadCoverInputs(version.id));
    const fieldValues = dto.fieldValues ?? (await this.loadFieldValueMap(version.id));

    const nextVersionNumber = quote.currentVersionNumber + 1;

    await this.db.transaction(async (tx) => {
      if (dto.customer) {
        await tx
          .update(quotes)
          .set({
            customerDisplayName: dto.customer.displayName ?? quote.customerDisplayName,
            customerPartyType: dto.customer.partyType ?? quote.customerPartyType,
            updatedBy: userId,
            updatedAt: new Date(),
          })
          .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)));

        if (quote.customerId) {
          await tx
            .update(customers)
            .set({
              displayName: dto.customer.displayName ?? quote.customerDisplayName,
              partyType: dto.customer.partyType ?? quote.customerPartyType,
              ...(dto.customer.email !== undefined ? { email: dto.customer.email } : {}),
              ...(dto.customer.phone !== undefined ? { phone: dto.customer.phone } : {}),
              updatedBy: userId,
              updatedAt: new Date(),
            })
            .where(and(eq(customers.id, quote.customerId), eq(customers.tenantId, tenantId)));
        }
      }

      const [newVersion] = await tx
        .insert(quoteVersions)
        .values({
          tenantId,
          quoteId: quote.id,
          versionNumber: nextVersionNumber,
          status: 'DRAFT',
          productVersionId: quote.productVersionId,
          inputSnapshot: {
            customer: dto.customer,
            fieldValues,
            risks,
            covers,
          },
          configSnapshot: quote.configSnapshot,
          createdBy: userId,
        })
        .returning();

      if (!newVersion) throw new AppError('INTERNAL', 'Failed to create quote version', 500);

      await this.persistVersionChildren(tx, {
        tenantId,
        quoteId: quote.id,
        versionId: newVersion.id,
        risks,
        covers,
        fieldValues,
        snapshot,
      });

      await tx
        .update(quotes)
        .set({
          status: 'DRAFT',
          currentVersionNumber: nextVersionNumber,
          subClassId: dto.subClassId === undefined ? quote.subClassId : dto.subClassId,
          currencyCode: dto.currencyCode ?? quote.currencyCode,
          channel: dto.channel ?? quote.channel,
          effectiveDate:
            dto.effectiveDate === undefined
              ? quote.effectiveDate
              : dto.effectiveDate
                ? new Date(dto.effectiveDate)
                : null,
          expiryDate:
            dto.expiryDate === undefined
              ? quote.expiryDate
              : dto.expiryDate
                ? new Date(dto.expiryDate)
                : null,
          updatedBy: userId,
          updatedAt: new Date(),
          totalPremium: '0',
          totalTax: '0',
          totalFees: '0',
          totalPayable: '0',
        })
        .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)));
    });

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'QUOTE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { versionNumber: nextVersionNumber },
    });
    await this.audit.write({
      action: 'VERSION_CREATE',
      resourceType: 'QUOTE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { versionNumber: nextVersionNumber },
    });

    return this.getQuote(id);
  }

  async validateQuote(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const assembled = await this.getQuote(id);
    const issues = this.runValidation(assembled);

    await this.audit.write({
      action: 'VALIDATE',
      resourceType: 'QUOTE',
      resourceId: id,
      result: issues.length ? 'FAILURE' : 'SUCCESS',
      metadata: { issueCount: issues.length, tenantId },
    });

    return { valid: issues.length === 0, issues };
  }

  async calculateQuote(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const assembled = await this.getQuote(id);
    const quote = assembled.quote;
    if (!['DRAFT', 'RATED', 'REFERRED', 'APPROVAL_PENDING'].includes(quote.status)) {
      throw new AppError('CONFLICT', 'Quote cannot be calculated in current status', 409);
    }

    const issues = this.runValidation(assembled);
    if (issues.length) {
      throw new AppError('VALIDATION_FAILED', 'Quote validation failed', 400, { issues });
    }

    const configSnapshot = quote.configSnapshot as unknown as QuoteConfigSnapshot;
    const version = assembled.currentVersion;
    const fieldValues = Object.fromEntries(
      assembled.fieldValues
        .filter((f) => !f.quoteRiskId)
        .map((f) => [f.fieldCode, f.value]),
    );
    for (const risk of assembled.risks) {
      Object.assign(fieldValues, risk.fieldValues ?? {});
    }

    const selectedCovers = assembled.covers.filter((c) => c.selected).map((c) => c.coverCode);
    const pricingConfig = (configSnapshot.pricingConfig ?? {}) as PricingConfig;
    const sumInsuredField = pricingConfig.sumInsuredField ?? 'risk.sumInsured';
    const sumInsured = resolveSumInsured(fieldValues, sumInsuredField);

    const ruleContext: Record<string, unknown> = {
      ...fieldValues,
      currencyCode: quote.currencyCode,
      productCode: configSnapshot.productSnapshot.product.code,
      lobCode: configSnapshot.productSnapshot.product.lobCode,
      sumInsured: Number(sumInsured),
    };

    // Convenience aliases used by seeded rules
    if (fieldValues['vehicle.manufactureYear'] != null) {
      const year = Number(fieldValues['vehicle.manufactureYear']);
      if (!Number.isNaN(year)) {
        ruleContext['vehicle.age'] = new Date().getFullYear() - year;
      }
    }

    const ruleResult = evaluateRules(configSnapshot.rules ?? [], ruleContext);
    const pricing = calculatePremium({
      currencyCode: quote.currencyCode,
      sumInsured,
      selectedCoverCodes: selectedCovers,
      pricingConfig,
      tariffCode: ruleResult.tariffCode,
    });

    const mapped = mapRuleOutcomeToQuoteStatus(ruleResult.outcome);
    let nextStatus: QuoteStatus = mapped ?? 'RATED';
    if (mapped === 'DECLINED') {
      nextStatus = 'DECLINED';
    } else if (mapped === 'REFERRED') {
      nextStatus = 'REFERRED';
    } else if (mapped === 'APPROVAL_PENDING') {
      nextStatus = 'APPROVAL_PENDING';
    }

    if (quote.status !== nextStatus && !canTransitionQuoteStatus(quote.status as QuoteStatus, nextStatus)) {
      // Allow DRAFT → RATED / REFERRED / APPROVAL_PENDING / DECLINED via calculate
      if (!(quote.status === 'DRAFT' || quote.status === 'RATED' || quote.status === 'REFERRED')) {
        assertQuoteStatusTransition(quote.status as QuoteStatus, nextStatus);
      }
    }

    await this.db.transaction(async (tx) => {
      await tx
        .delete(quotePremiumComponents)
        .where(
          and(
            eq(quotePremiumComponents.quoteVersionId, version.id),
            eq(quotePremiumComponents.tenantId, tenantId),
          ),
        );
      await tx
        .delete(quoteRuleResults)
        .where(and(eq(quoteRuleResults.quoteVersionId, version.id), eq(quoteRuleResults.tenantId, tenantId)));

      if (pricing.components.length) {
        await tx.insert(quotePremiumComponents).values(
          pricing.components.map((c) => ({
            tenantId,
            quoteId: quote.id,
            quoteVersionId: version.id,
            componentType: c.componentType,
            code: c.code,
            nameKey: c.nameKey,
            amount: c.amount,
            currencyCode: c.currencyCode,
            displayOrder: c.displayOrder,
            metadata: c.metadata ?? {},
          })),
        );
      }

      if (ruleResult.fired.length) {
        await tx.insert(quoteRuleResults).values(
          ruleResult.fired.map((f) => ({
            tenantId,
            quoteId: quote.id,
            quoteVersionId: version.id,
            ruleCode: f.ruleCode,
            outcome: f.outcome,
            messages: f.messages,
            details: { setValues: f.setValues, tariffCode: f.tariffCode },
          })),
        );
      }

      if (nextStatus === 'APPROVAL_PENDING') {
        await tx.insert(quoteApprovals).values({
          tenantId,
          quoteId: quote.id,
          quoteVersionId: version.id,
          status: 'PENDING',
          reasonKey: ruleResult.messages[0]?.messageKey ?? 'quote.approval.required',
          reasonText: ruleResult.messages[0]?.messageCode ?? null,
        });
      }

      await tx
        .update(quoteVersions)
        .set({
          status: nextStatus,
          calculationTrace: pricing.trace as unknown as Record<string, unknown>,
          ruleResult: ruleResult as unknown as Record<string, unknown>,
          totalPremium: pricing.totalPremium,
          totalTax: pricing.totalTax,
          totalFees: pricing.totalFees,
          totalPayable: pricing.totalPayable,
        })
        .where(and(eq(quoteVersions.id, version.id), eq(quoteVersions.tenantId, tenantId)));

      await tx
        .update(quotes)
        .set({
          status: nextStatus,
          totalPremium: pricing.totalPremium,
          totalTax: pricing.totalTax,
          totalFees: pricing.totalFees,
          totalPayable: pricing.totalPayable,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)));
    });

    await this.audit.write({
      action: 'CALCULATE',
      resourceType: 'QUOTE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { status: nextStatus, totalPayable: pricing.totalPayable },
    });
    if (nextStatus === 'REFERRED') {
      await this.audit.write({
        action: 'REFER',
        resourceType: 'QUOTE',
        resourceId: id,
        result: 'SUCCESS',
        metadata: { rules: ruleResult.fired.map((f) => f.ruleCode) },
      });
    }
    if (nextStatus === 'APPROVAL_PENDING') {
      await this.maybeStartQuoteWorkflow(id, pricing.totalPayable, quote.currencyCode, quote.productId);
    }

    return this.getQuote(id);
  }

  async submitQuote(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const quote = await this.findQuote(tenantId, id);
    if (!['RATED', 'REFERRED'].includes(quote.status)) {
      throw new AppError('CONFLICT', 'Quote must be rated before submit', 409);
    }
    const next: QuoteStatus = quote.status === 'REFERRED' ? 'APPROVAL_PENDING' : 'APPROVAL_PENDING';
    assertQuoteStatusTransition(quote.status as QuoteStatus, next);

    await this.db
      .update(quotes)
      .set({ status: next, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)));

    const version = await this.currentVersion(tenantId, quote);
    await this.db
      .update(quoteVersions)
      .set({ status: next })
      .where(and(eq(quoteVersions.id, version.id), eq(quoteVersions.tenantId, tenantId)));

    await this.db.insert(quoteApprovals).values({
      tenantId,
      quoteId: id,
      quoteVersionId: version.id,
      status: 'PENDING',
      reasonKey: 'quote.approval.required',
    });

    await this.audit.write({
      action: 'SUBMIT',
      resourceType: 'QUOTE',
      resourceId: id,
      result: 'SUCCESS',
    });

    await this.maybeStartQuoteWorkflow(id, quote.totalPayable, quote.currencyCode, quote.productId);

    return this.getQuote(id);
  }

  async approveQuote(id: string, dto: ApproveDeclineDto) {
    return this.decideApproval(id, 'APPROVED', dto);
  }

  async declineQuote(id: string, dto: ApproveDeclineDto) {
    return this.decideApproval(id, 'DECLINED', dto);
  }

  async listVersions(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findQuote(tenantId, id);
    const items = await this.db
      .select()
      .from(quoteVersions)
      .where(and(eq(quoteVersions.quoteId, id), eq(quoteVersions.tenantId, tenantId)))
      .orderBy(desc(quoteVersions.versionNumber));
    return { items };
  }

  // ─── internals ────────────────────────────────────────────────────────────

  private async decideApproval(id: string, decision: 'APPROVED' | 'DECLINED', dto: ApproveDeclineDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const quote = await this.findQuote(tenantId, id);
    if (quote.status !== 'APPROVAL_PENDING' && quote.status !== 'REFERRED') {
      throw new AppError('CONFLICT', 'Quote is not pending approval', 409);
    }
    assertQuoteStatusTransition(
      quote.status === 'REFERRED' ? 'REFERRED' : 'APPROVAL_PENDING',
      decision,
    );

    const version = await this.currentVersion(tenantId, quote);
    await this.db.transaction(async (tx) => {
      await tx
        .update(quotes)
        .set({ status: decision, updatedBy: userId, updatedAt: new Date() })
        .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)));
      await tx
        .update(quoteVersions)
        .set({ status: decision })
        .where(and(eq(quoteVersions.id, version.id), eq(quoteVersions.tenantId, tenantId)));
      await tx
        .update(quoteApprovals)
        .set({
          status: decision === 'APPROVED' ? 'APPROVED' : 'DECLINED',
          decidedBy: userId,
          decidedAt: new Date(),
          notes: dto.notes ?? null,
        })
        .where(
          and(
            eq(quoteApprovals.quoteId, id),
            eq(quoteApprovals.tenantId, tenantId),
            eq(quoteApprovals.status, 'PENDING'),
          ),
        );
    });

    await this.audit.write({
      action: decision === 'APPROVED' ? 'APPROVE' : 'DECLINE',
      resourceType: 'QUOTE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { notes: dto.notes ?? null },
    });

    return this.getQuote(id);
  }

  private runValidation(assembled: Awaited<ReturnType<QuotesService['assembleQuote']>>) {
    const configSnapshot = assembled.quote.configSnapshot as unknown as QuoteConfigSnapshot;
    const snapshot = configSnapshot.productSnapshot;
    const fieldMetaValues: Record<string, unknown> = {};
    for (const f of assembled.fieldValues) {
      if (!f.quoteRiskId) fieldMetaValues[f.fieldCode] = f.value;
    }
    for (const risk of assembled.risks) {
      Object.assign(fieldMetaValues, risk.fieldValues ?? {});
    }

    const runtimeFields = resolveQuoteRuntimeFields(
      snapshot,
      Object.fromEntries(
        assembled.runtimeFields.map((f) => [
          f.fieldCode,
          { labelKey: f.labelKey, technicalType: f.technicalType, required: f.required },
        ]),
      ),
    );

    return validateQuoteInputs({
      customerDisplayName: assembled.quote.customerDisplayName,
      currencyCode: assembled.quote.currencyCode,
      supportedCurrencies: snapshot.product.supportedCurrencies,
      productBusinessStatus: snapshot.product.businessStatus,
      effectiveFrom: snapshot.product.effectiveFrom,
      effectiveTo: snapshot.product.effectiveTo,
      fields: runtimeFields.map((f) => ({
        fieldCode: f.fieldCode,
        section: f.section,
        required: f.required,
        technicalType: f.technicalType,
      })),
      values: fieldMetaValues,
      covers: assembled.covers.map((c) => ({
        coverCode: c.coverCode,
        mandatory: c.mandatory,
        selected: c.selected,
        assignmentKind: c.assignmentKind,
      })),
      risks: assembled.risks.map((r) => ({
        riskTypeCode: r.riskTypeCode,
        sequence: r.sequence,
        fieldValues: (r.fieldValues ?? {}) as Record<string, unknown>,
      })),
    });
  }

  private async assembleQuote(tenantId: string, quote: typeof quotes.$inferSelect) {
    const version = await this.currentVersion(tenantId, quote);
    const [risks, covers, fieldValues, premiumComponents, ruleResults, approvals, product] =
      await Promise.all([
        this.db
          .select()
          .from(quoteRisks)
          .where(eq(quoteRisks.quoteVersionId, version.id))
          .orderBy(asc(quoteRisks.sequence)),
        this.db
          .select()
          .from(quoteCovers)
          .where(eq(quoteCovers.quoteVersionId, version.id)),
        this.db
          .select()
          .from(quoteFieldValues)
          .where(eq(quoteFieldValues.quoteVersionId, version.id)),
        this.db
          .select()
          .from(quotePremiumComponents)
          .where(eq(quotePremiumComponents.quoteVersionId, version.id))
          .orderBy(asc(quotePremiumComponents.displayOrder)),
        this.db
          .select()
          .from(quoteRuleResults)
          .where(eq(quoteRuleResults.quoteVersionId, version.id)),
        this.db
          .select()
          .from(quoteApprovals)
          .where(and(eq(quoteApprovals.quoteId, quote.id), eq(quoteApprovals.tenantId, tenantId)))
          .orderBy(desc(quoteApprovals.createdAt)),
        this.db
          .select()
          .from(insuranceProducts)
          .where(and(eq(insuranceProducts.id, quote.productId), eq(insuranceProducts.tenantId, tenantId)))
          .limit(1),
      ]);

    const configSnapshot = quote.configSnapshot as unknown as QuoteConfigSnapshot;
    const snapshot = configSnapshot?.productSnapshot;
    const fieldMeta = snapshot ? await this.loadFieldMeta(tenantId, snapshot) : {};
    const runtimeFields = snapshot ? resolveQuoteRuntimeFields(snapshot, fieldMeta) : [];

    let customer: {
      id: string;
      email: string | null;
      phone: string | null;
      externalRef: string | null;
      locale: string | null;
    } | null = null;
    if (quote.customerId) {
      const [row] = await this.db
        .select({
          id: customers.id,
          email: customers.email,
          phone: customers.phone,
          externalRef: customers.externalRef,
          locale: customers.locale,
        })
        .from(customers)
        .where(and(eq(customers.id, quote.customerId), eq(customers.tenantId, tenantId)))
        .limit(1);
      customer = row ?? null;
    }

    return {
      quote,
      customer,
      product: product[0] ?? null,
      currentVersion: version,
      risks,
      covers,
      fieldValues,
      premiumComponents,
      ruleResults,
      approvals,
      runtimeFields,
      allowedActions: this.allowedActions(quote.status as QuoteStatus),
    };
  }

  private allowedActions(status: QuoteStatus) {
    return {
      saveDraft: ['DRAFT', 'RATED', 'REFERRED'].includes(status),
      validate: ['DRAFT', 'RATED', 'REFERRED', 'APPROVAL_PENDING'].includes(status),
      calculate: ['DRAFT', 'RATED', 'REFERRED'].includes(status),
      submit: ['RATED', 'REFERRED'].includes(status),
      approve: ['APPROVAL_PENDING', 'REFERRED'].includes(status),
      decline: ['APPROVAL_PENDING', 'REFERRED', 'RATED', 'DRAFT'].includes(status),
      issuePolicy: status === 'APPROVED',
    };
  }

  private async persistVersionChildren(
    tx: {
      insert: Database['insert'];
    },
    input: {
      tenantId: string;
      quoteId: string;
      versionId: string;
      risks: Array<{
        riskTypeCode: string;
        sequence?: number;
        displayName?: string;
        fieldValues: Record<string, unknown>;
      }>;
      covers: Array<{
        coverCode: string;
        selected: boolean;
        limitAmount?: string | null;
        deductibleAmount?: string | null;
        excessAmount?: string | null;
        sublimitAmount?: string | null;
      }>;
      fieldValues: Record<string, unknown>;
      snapshot: ProductSnapshot;
    },
  ) {
    const coverByCode = new Map(input.snapshot.covers.map((c) => [c.coverCode, c]));
    const riskRows = [];
    for (let i = 0; i < input.risks.length; i++) {
      const risk = input.risks[i]!;
      const [row] = await tx
        .insert(quoteRisks)
        .values({
          tenantId: input.tenantId,
          quoteId: input.quoteId,
          quoteVersionId: input.versionId,
          riskTypeCode: risk.riskTypeCode,
          sequence: risk.sequence ?? i + 1,
          displayName: risk.displayName ?? risk.riskTypeCode,
          fieldValues: risk.fieldValues ?? {},
        })
        .returning();
      riskRows.push(row);
    }

    if (input.covers.length) {
      await tx.insert(quoteCovers).values(
        input.covers.map((c) => {
          const cfg = coverByCode.get(c.coverCode);
          return {
            tenantId: input.tenantId,
            quoteId: input.quoteId,
            quoteVersionId: input.versionId,
            coverCode: c.coverCode,
            assignmentKind: cfg?.assignmentKind ?? 'OPTIONAL',
            selected: cfg?.mandatory ? true : c.selected,
            mandatory: cfg?.mandatory ?? false,
            limitAmount: c.limitAmount ?? null,
            deductibleAmount: c.deductibleAmount ?? null,
            excessAmount: c.excessAmount ?? null,
            sublimitAmount: c.sublimitAmount ?? null,
          };
        }),
      );
    }

    const productFieldEntries = Object.entries(input.fieldValues);
    if (productFieldEntries.length) {
      await tx.insert(quoteFieldValues).values(
        productFieldEntries.map(([fieldCode, value]) => ({
          tenantId: input.tenantId,
          quoteId: input.quoteId,
          quoteVersionId: input.versionId,
          quoteRiskId: null,
          fieldCode,
          section: 'main',
          value,
        })),
      );
    }

    for (const risk of riskRows) {
      if (!risk) continue;
      const entries = Object.entries((risk.fieldValues ?? {}) as Record<string, unknown>);
      if (!entries.length) continue;
      await tx.insert(quoteFieldValues).values(
        entries.map(([fieldCode, value]) => ({
          tenantId: input.tenantId,
          quoteId: input.quoteId,
          quoteVersionId: input.versionId,
          quoteRiskId: risk.id,
          fieldCode,
          section: 'risk',
          value,
        })),
      );
    }
  }

  private async loadRiskInputs(versionId: string) {
    const rows = await this.db.select().from(quoteRisks).where(eq(quoteRisks.quoteVersionId, versionId));
    return rows.map((r) => ({
      riskTypeCode: r.riskTypeCode,
      sequence: r.sequence,
      displayName: r.displayName,
      fieldValues: (r.fieldValues ?? {}) as Record<string, unknown>,
    }));
  }

  private async loadCoverInputs(versionId: string) {
    const rows = await this.db.select().from(quoteCovers).where(eq(quoteCovers.quoteVersionId, versionId));
    return rows.map((r) => ({
      coverCode: r.coverCode,
      selected: r.selected,
      limitAmount: r.limitAmount,
      deductibleAmount: r.deductibleAmount,
      excessAmount: r.excessAmount,
      sublimitAmount: r.sublimitAmount,
    }));
  }

  private async loadFieldValueMap(versionId: string) {
    const rows = await this.db
      .select()
      .from(quoteFieldValues)
      .where(and(eq(quoteFieldValues.quoteVersionId, versionId), isNull(quoteFieldValues.quoteRiskId)));
    return Object.fromEntries(rows.map((r) => [r.fieldCode, r.value]));
  }

  private async currentVersion(tenantId: string, quote: typeof quotes.$inferSelect) {
    const [version] = await this.db
      .select()
      .from(quoteVersions)
      .where(
        and(
          eq(quoteVersions.tenantId, tenantId),
          eq(quoteVersions.quoteId, quote.id),
          eq(quoteVersions.versionNumber, quote.currentVersionNumber),
        ),
      )
      .limit(1);
    if (!version) notFound('Quote version not found');
    return version;
  }

  private async findQuote(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.tenantId, tenantId)))
      .limit(1);
    if (!row) notFound();
    return row;
  }

  private async findProduct(tenantId: string, productId: string) {
    const [row] = await this.db
      .select()
      .from(insuranceProducts)
      .where(and(eq(insuranceProducts.id, productId), eq(insuranceProducts.tenantId, tenantId)))
      .limit(1);
    if (!row) notFound('Product not found');
    return row;
  }

  private async requirePublishedVersion(tenantId: string, configurationItemId: string) {
    const [published] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, configurationItemId),
          eq(configurationVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber))
      .limit(1);
    if (!published) {
      throw new AppError('CONFLICT', 'Product has no published version', 409);
    }
    return published;
  }

  private async resolveProductSnapshot(
    productId: string,
    published: typeof configurationVersions.$inferSelect,
  ): Promise<ProductSnapshot> {
    // Prefer live relational snapshot so field/cover/risk assignments are complete;
    // pin published version id on the quote for immutability of version identity.
    const live = await this.insurance.buildSnapshot(productId);
    const payload = published.payload as Partial<ProductSnapshot> | null;
    if (payload?.schemaVersion === 1 && Array.isArray(payload.fieldAssignments) && payload.fieldAssignments.length) {
      return {
        ...live,
        ...payload,
        product: { ...live.product, ...(payload.product ?? {}) },
        fieldAssignments: payload.fieldAssignments.length ? payload.fieldAssignments : live.fieldAssignments,
        covers: payload.covers?.length ? payload.covers : live.covers,
        risks: payload.risks?.length ? payload.risks : live.risks,
      } as ProductSnapshot;
    }
    return live;
  }

  private async loadFieldMeta(tenantId: string, snapshot: ProductSnapshot) {
    const codes = snapshot.fieldAssignments
      .map((f) => f.fieldCode)
      .filter((c): c is string => Boolean(c));
    const itemIds = snapshot.fieldAssignments.map((f) => f.fieldItemId);
    if (!itemIds.length) return {};

    const items = await this.db
      .select()
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.tenantId, tenantId),
          or(inArray(configurationItems.id, itemIds), codes.length ? inArray(configurationItems.code, codes) : sql`false`),
        ),
      );

    const defs = await this.db
      .select()
      .from(fieldDefinitions)
      .where(
        and(
          eq(fieldDefinitions.tenantId, tenantId),
          inArray(
            fieldDefinitions.configurationItemId,
            items.map((i) => i.id),
          ),
        ),
      );

    const defByItem = new Map(defs.map((d) => [d.configurationItemId, d]));
    const meta: Record<string, { labelKey?: string; technicalType?: string; required?: boolean }> = {};
    for (const item of items) {
      const def = defByItem.get(item.id);
      meta[item.code] = {
        labelKey: def?.labelKey || `field.${item.code}.label`,
        technicalType: def?.technicalType,
        required: def?.required,
      };
      meta[item.id] = meta[item.code]!;
    }
    return meta;
  }

  private async loadRules(
    tenantId: string,
    productCode: string,
    lobCode: string,
  ): Promise<BusinessRuleDefinition[]> {
    const rows = await this.db
      .select()
      .from(businessRules)
      .where(
        and(
          eq(businessRules.status, 'ACTIVE'),
          or(eq(businessRules.tenantId, tenantId), isNull(businessRules.tenantId)),
        ),
      )
      .orderBy(asc(businessRules.priority));

    return rows
      .filter((r) => {
        if (r.productCode && r.productCode !== productCode) return false;
        if (r.lobCode && r.lobCode !== lobCode) return false;
        return true;
      })
      .map((r) => ({
        code: r.code,
        nameKey: r.nameKey,
        descriptionKey: r.descriptionKey,
        scope: r.scope,
        priority: r.priority,
        conditions: (r.conditions ?? []) as BusinessRuleDefinition['conditions'],
        actions: (r.actions ?? []) as BusinessRuleDefinition['actions'],
        status: r.status,
      }));
  }

  private async nextQuoteNumber(tenantId: string): Promise<string> {
    const year = new Date().getFullYear();
    return this.db.transaction(async (tx) => {
      let [seq] = await tx
        .select()
        .from(quoteNumberSequences)
        .where(eq(quoteNumberSequences.tenantId, tenantId))
        .for('update')
        .limit(1);

      if (!seq) {
        const [created] = await tx
          .insert(quoteNumberSequences)
          .values({
            tenantId,
            prefix: 'Q',
            includeYear: true,
            padding: 6,
            lastSequence: 0,
            yearKey: year,
          })
          .returning();
        seq = created!;
        // Re-lock after insert for concurrent creators
        [seq] = await tx
          .select()
          .from(quoteNumberSequences)
          .where(eq(quoteNumberSequences.id, seq.id))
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
        .update(quoteNumberSequences)
        .set({ lastSequence: next, yearKey, updatedAt: new Date() })
        .where(and(eq(quoteNumberSequences.id, seq!.id), eq(quoteNumberSequences.tenantId, tenantId)));

      return formatQuoteNumber(
        {
          prefix: seq!.prefix,
          includeYear: seq!.includeYear,
          padding: seq!.padding,
          lastSequence: next,
          yearKey,
        },
        next,
        year,
      );
    });
  }

  /** Phase 17 — best-effort start of configured QUOTE_APPROVAL workflow. */
  private async maybeStartQuoteWorkflow(
    quoteId: string,
    premium: string | null | undefined,
    currencyCode: string,
    productId: string,
  ) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    if (this.workflows) {
      try {
        await this.workflows.startWorkflow({
          workflowCode: 'QUOTE_APPROVAL',
          resourceType: 'QUOTE',
          resourceId: quoteId,
          productId,
          context: {
            premium: premium ?? '0',
            currencyCode,
          },
          idempotencyKey: `QUOTE_APPROVAL:${quoteId}`,
        });
      } catch {
        // Workflow start is best-effort when template missing or already started
      }
    }

    // Phase 18 — QUOTE_APPROVAL_REQUIRED notification (durable, not in provider TX)
    if (this.notifications) {
      try {
        const [quote] = await this.db.select().from(quotes).where(eq(quotes.id, quoteId)).limit(1);
        let ownerEmail: string | undefined;
        if (quote?.createdBy) {
          const [u] = await this.db
            .select({ email: users.email })
            .from(users)
            .where(eq(users.id, quote.createdBy))
            .limit(1);
          ownerEmail = u?.email;
        }
        await this.notifications.publishInternal({
          tenantId,
          eventCode: 'QUOTE_APPROVAL_REQUIRED',
          resourceType: 'QUOTE',
          resourceId: quoteId,
          idempotencyKey: `QUOTE_APPROVAL_REQUIRED:${quoteId}:v${quote?.currentVersionNumber ?? 1}`,
          createdBy: userId,
          context: {
            ownerUserId: quote?.createdBy ?? userId,
            ownerUserEmail: ownerEmail,
            recipientUserId: quote?.createdBy ?? userId,
            roleUserIds: [userId],
            userEmails: ownerEmail && quote?.createdBy ? { [quote.createdBy]: ownerEmail } : {},
            quote: {
              quoteNumber: quote?.quoteNumber,
              status: quote?.status,
              premium: premium ?? '0',
              currencyCode,
            },
            notification: {
              title: 'Quote approval required',
              message: `Quote ${quote?.quoteNumber ?? quoteId} requires approval`,
              eventCode: 'QUOTE_APPROVAL_REQUIRED',
            },
            action: { label: 'Review quote', routeKey: 'quote.detail' },
            route: { key: 'quote.detail', params: { resourceId: quoteId } },
          },
        });
      } catch {
        // notification publish is best-effort
      }
    }
  }
}
