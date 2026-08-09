import { Inject, Injectable } from '@nestjs/common';
import {
  buildCommissionIdempotencyKey,
  buildReversalAmount,
  calculateAdjustmentCommission,
  calculateCommission,
  matchCommissionDefinition,
  selectHistoricalCommissionVersion,
  type CommissionRuleDefinition,
} from '@insuranex/commission-engine';
import { buildProducerSnapshot } from '@insuranex/distribution-engine';
import {
  commissionPayables,
  commissionRules,
  commissionRuleVersions,
  commissionStatements,
  commissionTransactionComponents,
  commissionTransactions,
  distributionChannels,
  insuranceLobs,
  insuranceProducts,
  policies,
  policyVersions,
  producers,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import {
  currencyScale,
  decimalIsNonZero,
  moneyAbs,
  moneyAdd,
  moneyFromDecimal,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { FinanceService } from '../finance/finance.service';
import type { CalculateCommissionDto, CreateCommissionRuleDto } from './commission.dto';

@Injectable()
export class CommissionService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
  ) {}

  async listRules() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(commissionRules)
      .where(eq(commissionRules.tenantId, tenantId))
      .orderBy(asc(commissionRules.code));
    return { items };
  }

  async createRule(dto: CreateCommissionRuleDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [rule] = await this.db
      .insert(commissionRules)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        status: 'DRAFT',
        currentVersionNumber: 1,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.db.insert(commissionRuleVersions).values({
      tenantId,
      ruleId: rule!.id,
      versionNumber: 1,
      status: 'DRAFT',
      effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
      definition: dto.definition,
      createdBy: userId,
    });
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'COMMISSION_RULE',
      resourceId: rule!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code },
    });
    return { rule };
  }

  async publishRule(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [rule] = await this.db
      .select()
      .from(commissionRules)
      .where(and(eq(commissionRules.id, id), eq(commissionRules.tenantId, tenantId)))
      .limit(1);
    if (!rule) throw new AppError('NOT_FOUND', 'Commission rule not found', 404);
    const versions = await this.db
      .select()
      .from(commissionRuleVersions)
      .where(eq(commissionRuleVersions.ruleId, id))
      .orderBy(desc(commissionRuleVersions.versionNumber));
    const draft = versions.find((v) => v.status === 'DRAFT' || v.status === 'APPROVED');
    if (!draft) throw new AppError('CONFLICT', 'No publishable version', 409);
    await this.db
      .update(commissionRuleVersions)
      .set({
        status: 'PUBLISHED',
        publishedAt: new Date(),
        publishedBy: userId,
      })
      .where(and(eq(commissionRuleVersions.id, draft.id), eq(commissionRuleVersions.tenantId, tenantId)));
    await this.db
      .update(commissionRules)
      .set({
        status: 'PUBLISHED',
        currentVersionNumber: draft.versionNumber,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(commissionRules.id, id), eq(commissionRules.tenantId, tenantId)));
    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'COMMISSION_RULE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { version: draft.versionNumber },
    });
    return this.listRules();
  }

  async listTransactions(
    policyId?: string,
    query?: { page?: string | number; pageSize?: string | number },
  ) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(commissionTransactions.tenantId, tenantId)];
    if (policyId) filters.push(eq(commissionTransactions.policyId, policyId));
    const where = and(...filters);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(commissionTransactions)
      .where(where);
    const items = await this.db
      .select()
      .from(commissionTransactions)
      .where(where)
      .orderBy(desc(commissionTransactions.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async listPayables() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(commissionPayables)
      .where(eq(commissionPayables.tenantId, tenantId))
      .orderBy(desc(commissionPayables.createdAt));
    return { items };
  }

  async listStatements() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(commissionStatements)
      .where(eq(commissionStatements.tenantId, tenantId))
      .orderBy(desc(commissionStatements.createdAt));
    return { items };
  }

  async buildStatement(producerId: string, periodCode: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [y, m] = periodCode.split('-').map(Number);
    if (!y || !m) throw new AppError('VALIDATION_ERROR', 'periodCode must be YYYY-MM', 400);
    const periodStart = new Date(Date.UTC(y, m - 1, 1));
    const periodEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59));

    const [existing] = await this.db
      .select()
      .from(commissionStatements)
      .where(
        and(
          eq(commissionStatements.tenantId, tenantId),
          eq(commissionStatements.producerId, producerId),
          eq(commissionStatements.periodCode, periodCode),
        ),
      )
      .limit(1);
    if (existing) return { statement: existing };

    const txs = await this.db
      .select()
      .from(commissionTransactions)
      .where(
        and(
          eq(commissionTransactions.tenantId, tenantId),
          eq(commissionTransactions.producerId, producerId),
          gte(commissionTransactions.createdAt, periodStart),
          lte(commissionTransactions.createdAt, periodEnd),
        ),
      );

    const currencyCode = txs[0]?.currencyCode ?? 'USD';
    const scale = currencyScale(currencyCode);
    let earned = moneyZero(currencyCode, scale);
    let adjustments = moneyZero(currencyCode, scale);
    let reversals = moneyZero(currencyCode, scale);
    const lineItems = txs.map((t) => {
      const cc = t.currencyCode || currencyCode;
      const amt = moneyFromDecimal(String(t.commissionAmount), cc, currencyScale(cc));
      if (t.transactionType === 'EARNED') earned = moneyAdd(earned, amt);
      else if (t.transactionType === 'ADJUSTMENT') adjustments = moneyAdd(adjustments, amt);
      else if (t.transactionType === 'REVERSAL' || t.transactionType === 'REFUND') reversals = moneyAdd(reversals, amt);
      return {
        transactionId: t.id,
        policyId: t.policyId,
        type: t.transactionType,
        basisAmount: t.basisAmount,
        commissionAmount: t.commissionAmount,
        currencyCode: t.currencyCode,
      };
    });
    const net = moneyAdd(moneyAdd(earned, adjustments), reversals);
    const [statement] = await this.db
      .insert(commissionStatements)
      .values({
        tenantId,
        producerId,
        periodCode,
        periodStart,
        periodEnd,
        currencyCode,
        totalEarned: moneyToDecimalString(earned),
        totalAdjustments: moneyToDecimalString(adjustments),
        totalReversals: moneyToDecimalString(reversals),
        netAmount: moneyToDecimalString(net),
        status: 'GENERATED',
        lineItems,
        createdBy: userId,
      })
      .returning();
    return { statement };
  }

  /**
   * Calculate and persist commission for a policy event (idempotent).
   * Also used internally after policy issuance / endorsement / cancellation.
   */
  async calculate(dto: CalculateCommissionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    return this.calculateInternal({ tenantId, userId, dto });
  }

  async calculateInternal(args: {
    tenantId: string;
    userId?: string | null;
    dto: CalculateCommissionDto;
  }) {
    const { tenantId, userId, dto } = args;
    const [policy] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.id, dto.policyId), eq(policies.tenantId, tenantId)))
      .limit(1);
    if (!policy) throw new AppError('NOT_FOUND', 'Policy not found', 404);

    const [version] = await this.db
      .select()
      .from(policyVersions)
      .where(
        and(
          eq(policyVersions.policyId, policy.id),
          eq(policyVersions.versionNumber, policy.currentVersionNumber),
          eq(policyVersions.tenantId, tenantId),
        ),
      )
      .limit(1);

    const producerId = policy.producerId;
    if (!producerId && !(dto.splits?.length)) {
      return { skipped: true, reason: 'NO_PRODUCER' };
    }

    const [lob] = await this.db
      .select()
      .from(insuranceLobs)
      .where(eq(insuranceLobs.id, policy.lobId))
      .limit(1);
    const [product] = await this.db
      .select()
      .from(insuranceProducts)
      .where(eq(insuranceProducts.id, policy.productId))
      .limit(1);

    const asOf = policy.issuedAt ?? new Date();
    const matchContext: Record<string, unknown> = {
      channel: policy.distributionChannelCode ?? 'DIRECT',
      lob: lob?.code ?? null,
      product: product?.code ?? null,
      producerType: null,
    };

    let primaryProducer = producerId
      ? (
          await this.db
            .select()
            .from(producers)
            .where(and(eq(producers.id, producerId), eq(producers.tenantId, tenantId)))
            .limit(1)
        )[0]
      : null;
    if (primaryProducer) matchContext.producerType = primaryProducer.producerType;

    const rules = await this.db
      .select()
      .from(commissionRules)
      .where(eq(commissionRules.tenantId, tenantId));

    let selectedVersion: (typeof commissionRuleVersions.$inferSelect) | null = null;
    let selectedRule: (typeof rules)[0] | null = null;
    let definition: CommissionRuleDefinition | null = null;

    for (const rule of rules) {
      const versions = await this.db
        .select()
        .from(commissionRuleVersions)
        .where(eq(commissionRuleVersions.ruleId, rule.id));
      const versionRow = selectHistoricalCommissionVersion(versions, asOf);
      if (!versionRow) continue;
      const def = versionRow.definition as CommissionRuleDefinition;
      if (matchCommissionDefinition(def, matchContext)) {
        selectedVersion = versionRow;
        selectedRule = rule;
        definition = def;
        break;
      }
    }
    if (!selectedVersion || !definition) {
      // Fallback: first published rule with empty match
      for (const rule of rules) {
        const versions = await this.db
          .select()
          .from(commissionRuleVersions)
          .where(eq(commissionRuleVersions.ruleId, rule.id));
        const versionRow = selectHistoricalCommissionVersion(versions, asOf);
        if (!versionRow) continue;
        const def = versionRow.definition as CommissionRuleDefinition;
        if (!def.match || Object.keys(def.match).length === 0) {
          selectedVersion = versionRow;
          selectedRule = rule;
          definition = def;
          break;
        }
      }
    }
    if (!selectedVersion || !definition || !selectedRule) {
      throw new AppError('COMMISSION_RULE_NOT_FOUND', 'No applicable commission rule', 409);
    }

    const txType =
      dto.transactionType ??
      (dto.sourceEvent === 'CANCELLATION'
        ? 'REVERSAL'
        : dto.sourceEvent === 'ENDORSEMENT'
          ? 'ADJUSTMENT'
          : 'EARNED');

    const splits =
      dto.splits?.length
        ? dto.splits
        : producerId
          ? [{ producerId, shareRate: '1', producerRole: 'PRIMARY' }]
          : [];

    const primaryId = splits[0]?.producerId ?? producerId!;
    const idempotencyKey = buildCommissionIdempotencyKey({
      transactionType: txType,
      policyId: policy.id,
      policyVersionId: version?.id,
      producerId: primaryId,
      ruleVersionId: selectedVersion.id,
      sourceEvent: dto.sourceEvent,
    });

    const [existing] = await this.db
      .select()
      .from(commissionTransactions)
      .where(
        and(
          eq(commissionTransactions.tenantId, tenantId),
          eq(commissionTransactions.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    if (existing) {
      return { transaction: existing, idempotent: true };
    }

    if (!primaryProducer || primaryProducer.id !== primaryId) {
      primaryProducer =
        (
          await this.db
            .select()
            .from(producers)
            .where(and(eq(producers.id, primaryId), eq(producers.tenantId, tenantId)))
            .limit(1)
        )[0] ?? null;
    }
    if (!primaryProducer) throw new AppError('NOT_FOUND', 'Producer not found', 404);

    let channelCode = policy.distributionChannelCode;
    if (primaryProducer.channelId) {
      const [ch] = await this.db
        .select()
        .from(distributionChannels)
        .where(eq(distributionChannels.id, primaryProducer.channelId))
        .limit(1);
      channelCode = channelCode ?? ch?.code ?? null;
    }

    let calc;
    if (txType === 'REVERSAL') {
      const [original] = await this.db
        .select()
        .from(commissionTransactions)
        .where(
          and(
            eq(commissionTransactions.tenantId, tenantId),
            eq(commissionTransactions.policyId, policy.id),
            eq(commissionTransactions.transactionType, 'EARNED'),
          ),
        )
        .orderBy(asc(commissionTransactions.createdAt))
        .limit(1);
      const amount = original
        ? buildReversalAmount(String(original.commissionAmount), policy.currencyCode)
        : buildReversalAmount('0', policy.currencyCode);
      calc = {
        basis: (original?.basis as CommissionRuleDefinition['basis']) ?? definition.basis,
        basisAmount: original?.basisAmount ?? '0',
        rate: original?.rate ? String(original.rate) : null,
        commissionAmount: amount,
        currencyCode: policy.currencyCode,
        components: [
          {
            producerId: primaryId,
            producerRole: 'PRIMARY',
            componentType: 'SHARE' as const,
            shareRate: '1',
            amount,
            sequence: 1,
          },
        ],
        trace: {
          reversalOf: original?.id ?? null,
          originalAmount: original?.commissionAmount ?? null,
        },
      };
    } else if (txType === 'ADJUSTMENT') {
      const adj = dto.premiumAdjustment ?? '0';
      calc = calculateAdjustmentCommission({
        definition,
        currencyCode: policy.currencyCode,
        premiumAdjustment: adj,
        producers: splits,
        ruleCode: selectedRule.code,
        ruleVersion: selectedVersion.versionNumber,
      });
    } else {
      calc = calculateCommission({
        definition,
        premiums: {
          currencyCode: policy.currencyCode,
          grossPremium: String(policy.totalPremium),
          netPremium: String(policy.totalPremium),
          premiumAfterTax: String(policy.totalPayable),
        },
        producers: splits,
        ruleCode: selectedRule.code,
        ruleVersion: selectedVersion.versionNumber,
      });
    }

    try {
      const result = await this.db.transaction(async (tx) => {
        const [transaction] = await tx
          .insert(commissionTransactions)
          .values({
            tenantId,
            transactionType: txType,
            policyId: policy.id,
            policyVersionId: version?.id ?? null,
            producerId: primaryId,
            commissionRuleVersionId: selectedVersion!.id,
            currencyCode: calc.currencyCode,
            basis: calc.basis,
            basisAmount: calc.basisAmount,
            rate: calc.rate,
            commissionAmount: calc.commissionAmount,
            status: 'PAYABLE',
            idempotencyKey,
            sourceEvent: dto.sourceEvent,
            calculationTrace: calc.trace,
            producerSnapshot: buildProducerSnapshot({
              id: primaryProducer!.id,
              producerCode: primaryProducer!.producerCode,
              producerType: primaryProducer!.producerType,
              name: primaryProducer!.name,
              legalName: primaryProducer!.legalName,
              channelCode,
            }),
            createdBy: userId ?? null,
          })
          .returning();

        if (calc.components.length) {
          await tx.insert(commissionTransactionComponents).values(
            calc.components.map((c) => ({
              tenantId,
              transactionId: transaction!.id,
              producerId: c.producerId,
              componentType: c.componentType,
              shareRate: c.shareRate,
              amount: c.amount,
              currencyCode: calc.currencyCode,
              sequence: c.sequence,
            })),
          );
        }

        const absAmount = moneyToDecimalString(
          moneyAbs(moneyFromDecimal(String(calc.commissionAmount), calc.currencyCode, currencyScale(calc.currencyCode))),
        );
        if (txType !== 'REVERSAL' && decimalIsNonZero(calc.commissionAmount, calc.currencyCode)) {
          await tx.insert(commissionPayables).values({
            tenantId,
            producerId: primaryId,
            transactionId: transaction!.id,
            currencyCode: calc.currencyCode,
            amount: absAmount,
            outstandingAmount: absAmount,
            status: 'PAYABLE',
          });
        }

        // Phase 14 — durable commission finance outbox event (same TX)
        if (dto.autoPostFinance !== false && decimalIsNonZero(calc.commissionAmount, calc.currencyCode)) {
          const eventType =
            txType === 'REVERSAL'
              ? 'COMMISSION_REVERSED'
              : txType === 'ADJUSTMENT'
                ? 'COMMISSION_ADJUSTED'
                : 'COMMISSION_EARNED';
          const amount =
            txType === 'REVERSAL'
              ? absAmount
              : calc.commissionAmount;
          await this.finance.enqueueEventInternal({
            tenantId,
            userId,
            db: tx,
            dto: {
              eventType,
              sourceModule: 'COMMISSION',
              sourceId: transaction!.id,
              currencyCode: calc.currencyCode,
              amount,
              adjustment: txType === 'ADJUSTMENT' ? calc.commissionAmount : undefined,
              idempotencyKey: `${eventType}:COMMISSION:${transaction!.id}`,
              metadata: {
                policyId: policy.id,
                producerId: primaryId,
                commissionTransactionId: transaction!.id,
                aggregateType: 'COMMISSION',
                aggregateId: transaction!.id,
              },
            },
          });
        }

        return transaction!;
      });

      await this.audit.write({
        action: 'CALCULATE',
        resourceType: 'COMMISSION_TRANSACTION',
        resourceId: result.id,
        result: 'SUCCESS',
        metadata: {
          policyId: policy.id,
          amount: calc.commissionAmount,
          type: txType,
        },
      });

      return { transaction: result, calculation: calc, idempotent: false };
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        const [again] = await this.db
          .select()
          .from(commissionTransactions)
          .where(
            and(
              eq(commissionTransactions.tenantId, tenantId),
              eq(commissionTransactions.idempotencyKey, idempotencyKey),
            ),
          )
          .limit(1);
        if (again) return { transaction: again, idempotent: true };
      }
      throw err;
    }
  }

  async getPolicyCommission(policyId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [policy] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.id, policyId), eq(policies.tenantId, tenantId)))
      .limit(1);
    if (!policy) throw new AppError('NOT_FOUND', 'Policy not found', 404);
    const items = await this.db
      .select()
      .from(commissionTransactions)
      .where(
        and(
          eq(commissionTransactions.tenantId, tenantId),
          eq(commissionTransactions.policyId, policyId),
        ),
      )
      .orderBy(asc(commissionTransactions.createdAt));
    const currencyCode = policy.currencyCode;
    const scale = currencyScale(currencyCode);
    let total = moneyZero(currencyCode, scale);
    for (const t of items) {
      total = moneyAdd(
        total,
        moneyFromDecimal(String(t.commissionAmount), t.currencyCode || currencyCode, currencyScale(t.currencyCode || currencyCode)),
      );
    }
    return {
      policy: {
        id: policy.id,
        policyNumber: policy.policyNumber,
        producerId: policy.producerId,
        producerCode: policy.producerCode,
        distributionChannelCode: policy.distributionChannelCode,
        producerSnapshot: policy.producerSnapshot,
        totalPremium: policy.totalPremium,
        currencyCode: policy.currencyCode,
      },
      transactions: items,
      totalCommission: moneyToDecimalString(total),
    };
  }
}
