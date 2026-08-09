import { Inject, Injectable, forwardRef } from '@nestjs/common';
import type { PolicyIssuanceSnapshot } from '@insuranex/policy-engine';
import {
  applyChangesInMemory,
  assertOptimisticConcurrency,
  assertTransactionStatusTransition,
  buildBeforeAfter,
  buildExecutionKey,
  recalculatePremiumImpact,
  validateEffectiveDate,
  type PolicyChangeItem,
  type PolicyTransactionKind,
  type PolicyTransactionStatus,
} from '@insuranex/policy-transaction-engine';
import type { PricingConfig } from '@insuranex/rating-engine';
import { decimalIsNegative, decimalIsNonZero } from '@insuranex/rating-engine';
import type { BusinessRuleDefinition } from '@insuranex/rule-engine';
import {
  policies,
  policyCovers,
  policyPremiumComponents,
  policyRisks,
  policyTransactionApprovals,
  policyTransactionChanges,
  policyTransactions,
  policyTransactionTypes,
  policyVersions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, or, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { CommissionService } from '../commission/commission.service';
import { DATABASE } from '../database/database.tokens';
import { FinanceService } from '../finance/finance.service';
import { ReinsuranceService } from '../reinsurance/reinsurance.service';
import { PoliciesService } from './policies.service';
import type { CreateTransactionDto, DecideDto, UpdateTransactionDto } from './transactions.dto';

function notFound(message = 'Transaction not found'): never {
  throw new AppError('NOT_FOUND', message, 404);
}

@Injectable()
export class PolicyTransactionsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly policiesService: PoliciesService,
    @Inject(forwardRef(() => ReinsuranceService)) private readonly reinsurance: ReinsuranceService,
    private readonly finance: FinanceService,
    private readonly commission: CommissionService,
  ) {}

  async listTypes(policyId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const assembled = await this.policiesService.getPolicy(policyId);
    const productCode = assembled.product?.code;
    const rows = await this.db
      .select()
      .from(policyTransactionTypes)
      .where(
        and(
          eq(policyTransactionTypes.status, 'ACTIVE'),
          or(eq(policyTransactionTypes.tenantId, tenantId), isNull(policyTransactionTypes.tenantId)),
        ),
      )
      .orderBy(asc(policyTransactionTypes.code));

    const items = rows.filter((t) => {
      const products = (t.applicableProducts ?? []) as string[];
      const lobs = (t.applicableLobs ?? []) as string[];
      const lobCode =
        (
          assembled.policy.snapshot as {
            quoteConfigSnapshot?: { productSnapshot?: { product?: { lobCode?: string } } };
          }
        ).quoteConfigSnapshot?.productSnapshot?.product?.lobCode ??
        (assembled.product as { lobCode?: string } | null)?.lobCode;
      if (products.length && productCode && !products.includes(productCode) && !products.includes('*')) {
        return false;
      }
      if (lobs.length && lobCode && !lobs.includes(lobCode) && !lobs.includes('*')) {
        return false;
      }
      return true;
    });
    return { items };
  }

  async listTransactions(policyId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.policiesService.getPolicy(policyId);
    const items = await this.db
      .select()
      .from(policyTransactions)
      .where(and(eq(policyTransactions.policyId, policyId), eq(policyTransactions.tenantId, tenantId)))
      .orderBy(desc(policyTransactions.createdAt));
    return { items };
  }

  async getTransaction(policyId: string, transactionId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    const changes = await this.db
      .select()
      .from(policyTransactionChanges)
      .where(eq(policyTransactionChanges.transactionId, tx.id))
      .orderBy(asc(policyTransactionChanges.displayOrder));
    const approvals = await this.db
      .select()
      .from(policyTransactionApprovals)
      .where(eq(policyTransactionApprovals.transactionId, tx.id))
      .orderBy(desc(policyTransactionApprovals.createdAt));

    return {
      transaction: tx,
      changes,
      approvals,
      beforeAfter: buildBeforeAfter(
        changes.map((c) => ({
          fieldKey: c.fieldKey,
          op: c.op as PolicyChangeItem['op'],
          oldValue: c.oldValue,
          newValue: c.newValue,
          section: c.section,
        })),
      ),
    };
  }

  async createTransaction(policyId: string, dto: CreateTransactionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const assembled = await this.policiesService.getPolicy(policyId);
    const policy = assembled.policy;
    if (!['ISSUED', 'ACTIVE', 'CANCELLED'].includes(policy.status)) {
      throw new AppError('CONFLICT', 'Policy cannot be serviced in current status', 409);
    }

    const type = await this.findType(tenantId, dto.transactionTypeCode);
    if (type.transactionKind === 'REINSTATEMENT' && policy.status !== 'CANCELLED') {
      throw new AppError('CONFLICT', 'Reinstatement requires a cancelled policy', 409);
    }
    if (type.transactionKind === 'CANCELLATION' && policy.status === 'CANCELLED') {
      throw new AppError('CONFLICT', 'Policy is already cancelled', 409);
    }

    const currentValues = this.extractCurrentValues(assembled);
    const changes = this.enrichChanges(dto.changes as PolicyChangeItem[], currentValues);
    const effectiveDate = dto.effectiveDate ? new Date(dto.effectiveDate) : new Date();
    const dateIssues = validateEffectiveDate({
      effectiveDate,
      policyEffectiveFrom: policy.effectiveFrom,
      policyEffectiveTo: policy.effectiveTo,
      allowBackdating: type.allowBackdating,
    });
    if (dateIssues.length) {
      throw new AppError('VALIDATION_FAILED', 'Effective date validation failed', 400, { issues: dateIssues });
    }

    const tempId = randomUUID();
    const executionKey = buildExecutionKey(policy.id, tempId);
    const impact = this.computeImpact(assembled, changes, type.recalculationRequired);

    const [row] = await this.db
      .insert(policyTransactions)
      .values({
        id: tempId,
        tenantId,
        policyId: policy.id,
        transactionTypeId: type.id,
        transactionTypeCode: type.code,
        transactionKind: type.transactionKind as PolicyTransactionKind,
        status: 'DRAFT',
        basePolicyVersionNumber: policy.currentVersionNumber,
        executionKey,
        effectiveDate,
        reasonCode: dto.reasonCode ?? null,
        reasonText: dto.reasonText ?? null,
        currencyCode: policy.currencyCode,
        previousTotalPayable: impact.previousTotalPayable,
        newTotalPayable: impact.newTotalPayable,
        premiumAdjustment: impact.premiumAdjustment,
        changeSet: changes,
        proposedSnapshot: impact.proposedSnapshot,
        calculationTrace: impact.calculationTrace,
        ruleResult: impact.ruleResult,
        requiresApproval: type.requiresApproval || impact.requiresApproval,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (!row) throw new AppError('INTERNAL', 'Failed to create transaction', 500);

    if (changes.length) {
      await this.db.insert(policyTransactionChanges).values(
        changes.map((c, i) => ({
          tenantId,
          transactionId: row.id,
          fieldKey: c.fieldKey,
          op: c.op,
          oldValue: c.oldValue ?? null,
          newValue: c.newValue ?? null,
          section: c.section ?? 'main',
          displayOrder: i,
        })),
      );
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { policyId, type: type.code },
    });

    return this.getTransaction(policyId, row.id);
  }

  async updateTransaction(policyId: string, transactionId: string, dto: UpdateTransactionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    if (!['DRAFT', 'VALIDATED', 'REJECTED'].includes(tx.status)) {
      throw new AppError('CONFLICT', 'Transaction cannot be edited in current status', 409);
    }

    const assembled = await this.policiesService.getPolicy(policyId);
    const type = await this.findType(tenantId, tx.transactionTypeCode);
    const currentValues = this.extractCurrentValues(assembled);
    const changes = dto.changes
      ? this.enrichChanges(dto.changes as PolicyChangeItem[], currentValues)
      : ((tx.changeSet ?? []) as PolicyChangeItem[]);
    const effectiveDate = dto.effectiveDate ? new Date(dto.effectiveDate) : tx.effectiveDate;
    const impact = this.computeImpact(assembled, changes, type.recalculationRequired);

    await this.db.transaction(async (dbTx) => {
      await dbTx
        .update(policyTransactions)
        .set({
          effectiveDate,
          reasonCode: dto.reasonCode === undefined ? tx.reasonCode : dto.reasonCode,
          reasonText: dto.reasonText === undefined ? tx.reasonText : dto.reasonText,
          changeSet: changes,
          previousTotalPayable: impact.previousTotalPayable,
          newTotalPayable: impact.newTotalPayable,
          premiumAdjustment: impact.premiumAdjustment,
          proposedSnapshot: impact.proposedSnapshot,
          calculationTrace: impact.calculationTrace,
          ruleResult: impact.ruleResult,
          requiresApproval: type.requiresApproval || impact.requiresApproval,
          status: 'DRAFT',
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));

      await dbTx
        .delete(policyTransactionChanges)
        .where(
          and(
            eq(policyTransactionChanges.transactionId, tx.id),
            eq(policyTransactionChanges.tenantId, tenantId),
          ),
        );
      if (changes.length) {
        await dbTx.insert(policyTransactionChanges).values(
          changes.map((c, i) => ({
            tenantId,
            transactionId: tx.id,
            fieldKey: c.fieldKey,
            op: c.op,
            oldValue: c.oldValue ?? null,
            newValue: c.newValue ?? null,
            section: c.section ?? 'main',
            displayOrder: i,
          })),
        );
      }
    });

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
    });

    return this.getTransaction(policyId, transactionId);
  }

  async validateTransaction(policyId: string, transactionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    const assembled = await this.policiesService.getPolicy(policyId);
    const type = await this.findType(tenantId, tx.transactionTypeCode);
    const issues = validateEffectiveDate({
      effectiveDate: tx.effectiveDate,
      policyEffectiveFrom: assembled.policy.effectiveFrom,
      policyEffectiveTo: assembled.policy.effectiveTo,
      allowBackdating: type.allowBackdating,
    });
    if (!(tx.changeSet as unknown[])?.length && type.transactionKind === 'ENDORSEMENT') {
      issues.push({ code: 'CHANGE_SET_EMPTY', messageKey: 'txn.eligibility.change_set_empty' });
    }
    if (tx.basePolicyVersionNumber !== assembled.policy.currentVersionNumber) {
      issues.push({ code: 'POLICY_VERSION_CHANGED', messageKey: 'txn.eligibility.policy_version_changed' });
    }

    if (issues.length) {
      await this.audit.write({
        action: 'VALIDATE',
        resourceType: 'POLICY_TRANSACTION',
        resourceId: tx.id,
        result: 'FAILURE',
        metadata: { issues },
      });
      return { valid: false, issues };
    }

    assertTransactionStatusTransition(tx.status as PolicyTransactionStatus, 'VALIDATED');
    await this.db
      .update(policyTransactions)
      .set({ status: 'VALIDATED', updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));

    await this.audit.write({
      action: 'VALIDATE',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
    });

    return { valid: true, issues: [], transaction: await this.getTransaction(policyId, transactionId) };
  }

  async submitTransaction(policyId: string, transactionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    if (!['VALIDATED', 'DRAFT'].includes(tx.status)) {
      throw new AppError('CONFLICT', 'Transaction must be validated before submit', 409);
    }
    if (tx.status === 'DRAFT') {
      const validated = await this.validateTransaction(policyId, transactionId);
      if (!validated.valid) {
        throw new AppError('VALIDATION_FAILED', 'Transaction validation failed', 400, {
          issues: validated.issues,
        });
      }
    }

    const next: PolicyTransactionStatus = tx.requiresApproval ? 'APPROVAL_PENDING' : 'APPROVED';
    assertTransactionStatusTransition('VALIDATED', next);

    await this.db
      .update(policyTransactions)
      .set({
        status: next,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));

    if (next === 'APPROVAL_PENDING') {
      await this.db.insert(policyTransactionApprovals).values({
        tenantId,
        transactionId: tx.id,
        status: 'PENDING',
      });
    }

    await this.audit.write({
      action: 'SUBMIT',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
      metadata: { status: next },
    });

    return this.getTransaction(policyId, transactionId);
  }

  async cancelTransaction(policyId: string, transactionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    assertTransactionStatusTransition(tx.status as PolicyTransactionStatus, 'CANCELLED');
    await this.db
      .update(policyTransactions)
      .set({ status: 'CANCELLED', updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));
    await this.audit.write({
      action: 'CANCEL',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
    });
    return this.getTransaction(policyId, transactionId);
  }

  async approveTransaction(policyId: string, transactionId: string, dto: DecideDto) {
    return this.decide(policyId, transactionId, 'APPROVED', dto);
  }

  async rejectTransaction(policyId: string, transactionId: string, dto: DecideDto) {
    return this.decide(policyId, transactionId, 'REJECTED', dto);
  }

  async executeTransaction(policyId: string, transactionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);

    if (tx.status === 'EXECUTED' && tx.resultingPolicyVersionId) {
      return this.policiesService.getPolicy(policyId);
    }

    if (!['APPROVED', 'VALIDATED'].includes(tx.status) || (tx.requiresApproval && tx.status !== 'APPROVED')) {
      if (tx.status === 'VALIDATED' && !tx.requiresApproval) {
        // allow execute after validate when no approval required
      } else if (tx.status !== 'APPROVED') {
        throw new AppError('CONFLICT', 'Transaction is not ready for execution', 409);
      }
    }

    const assembled = await this.policiesService.getPolicy(policyId);
    try {
      assertOptimisticConcurrency({
        basePolicyVersionNumber: tx.basePolicyVersionNumber,
        currentPolicyVersionNumber: assembled.policy.currentVersionNumber,
      });
    } catch {
      throw new AppError('POLICY_VERSION_CHANGED', 'Policy version changed; rebase the transaction', 409);
    }

    const type = await this.findType(tenantId, tx.transactionTypeCode);
    const changes = (tx.changeSet ?? []) as PolicyChangeItem[];
    const nextVersionNumber = assembled.policy.currentVersionNumber + 1;
    const issuedAt = new Date();
    const snap = assembled.policy.snapshot as unknown as PolicyIssuanceSnapshot;
    const currentValues = this.extractCurrentValues(assembled);
    const applied = applyChangesInMemory({
      fieldValues: currentValues.fieldValues,
      selectedCoverCodes: currentValues.selectedCoverCodes,
      changes,
    });

    const impact = this.computeImpact(assembled, changes, type.recalculationRequired);
    let newStatus = assembled.policy.status;
    if (type.transactionKind === 'CANCELLATION') newStatus = 'CANCELLED';
    if (type.transactionKind === 'REINSTATEMENT') newStatus = 'ACTIVE';

    try {
      await this.db.transaction(async (dbTx) => {
        const [version] = await dbTx
          .insert(policyVersions)
          .values({
            tenantId,
            policyId: assembled.policy.id,
            versionNumber: nextVersionNumber,
            status: newStatus === 'CANCELLED' ? 'CANCELLED' : 'ISSUED',
            quoteVersionId: assembled.policy.quoteVersionId,
            productVersionId: assembled.policy.productVersionId,
            snapshot: {
              ...snap,
              ...impact.proposedSnapshot,
              sourceTransactionId: tx.id,
              sourceTransactionType: tx.transactionTypeCode,
              previousVersionNumber: assembled.policy.currentVersionNumber,
              issuedAt: issuedAt.toISOString(),
              totals: {
                totalPremium: impact.pricing?.totalPremium ?? String(assembled.policy.totalPremium),
                totalTax: impact.pricing?.totalTax ?? String(assembled.policy.totalTax),
                totalFees: impact.pricing?.totalFees ?? String(assembled.policy.totalFees),
                totalPayable: impact.newTotalPayable,
              },
            } as unknown as Record<string, unknown>,
            totalPremium: impact.pricing?.totalPremium ?? String(assembled.policy.totalPremium),
            totalTax: impact.pricing?.totalTax ?? String(assembled.policy.totalTax),
            totalFees: impact.pricing?.totalFees ?? String(assembled.policy.totalFees),
            totalPayable: impact.newTotalPayable,
            effectiveFrom: tx.effectiveDate,
            effectiveTo: assembled.policy.effectiveTo,
            issuedAt,
            issuedBy: userId,
          })
          .returning();

        if (!version) throw new AppError('INTERNAL', 'Failed to create policy version', 500);

        for (const risk of assembled.risks) {
          const fieldValues =
            risk.sequence === 1
              ? { ...(risk.fieldValues as Record<string, unknown>), ...applied.fieldValues }
              : (risk.fieldValues as Record<string, unknown>);
          await dbTx.insert(policyRisks).values({
            tenantId,
            policyId: assembled.policy.id,
            policyVersionId: version.id,
            riskTypeCode: risk.riskTypeCode,
            riskReference: risk.riskReference,
            sequence: risk.sequence,
            displayName: risk.displayName,
            fieldValues,
            riskSnapshot: { ...((risk.riskSnapshot as object) ?? {}), fieldValues },
          });
        }

        const coverMap = new Map(assembled.covers.map((c) => [c.coverCode, c]));
        for (const code of applied.selectedCoverCodes) {
          const prev = coverMap.get(code);
          await dbTx.insert(policyCovers).values({
            tenantId,
            policyId: assembled.policy.id,
            policyVersionId: version.id,
            coverCode: code,
            assignmentKind: prev?.assignmentKind ?? 'OPTIONAL',
            selected: true,
            mandatory: prev?.mandatory ?? false,
            limitAmount: prev?.limitAmount ?? null,
            deductibleAmount: prev?.deductibleAmount ?? null,
            excessAmount: prev?.excessAmount ?? null,
            sublimitAmount: prev?.sublimitAmount ?? null,
            coverSnapshot: { coverCode: code, selected: true },
          });
        }

        const components = impact.pricing?.components ?? assembled.premiumComponents;
        if (components.length) {
          await dbTx.insert(policyPremiumComponents).values(
            components.map((c, i) => ({
              tenantId,
              policyId: assembled.policy.id,
              policyVersionId: version.id,
              componentType: 'componentType' in c ? String(c.componentType) : String((c as { componentType: string }).componentType),
              code: c.code,
              nameKey: c.nameKey,
              amount: String(c.amount),
              currencyCode: 'currencyCode' in c ? String(c.currencyCode) : assembled.policy.currencyCode,
              displayOrder: 'displayOrder' in c ? Number(c.displayOrder) : i,
              metadata: {},
            })),
          );
        }

        await dbTx
          .update(policies)
          .set({
            currentVersionNumber: nextVersionNumber,
            status: newStatus as typeof policies.$inferSelect.status,
            totalPremium: impact.pricing?.totalPremium ?? String(assembled.policy.totalPremium),
            totalTax: impact.pricing?.totalTax ?? String(assembled.policy.totalTax),
            totalFees: impact.pricing?.totalFees ?? String(assembled.policy.totalFees),
            totalPayable: impact.newTotalPayable,
            snapshot: {
              ...snap,
              ...impact.proposedSnapshot,
              sourceTransactionId: tx.id,
            } as unknown as Record<string, unknown>,
            cancellationDate: type.transactionKind === 'CANCELLATION' ? tx.effectiveDate : assembled.policy.cancellationDate,
            updatedBy: userId,
            updatedAt: new Date(),
          })
          .where(and(eq(policies.id, assembled.policy.id), eq(policies.tenantId, tenantId)));

        await dbTx
          .update(policyTransactions)
          .set({
            status: 'EXECUTED',
            resultingPolicyVersionId: version.id,
            resultingPolicyVersionNumber: nextVersionNumber,
            executedAt: issuedAt,
            executedBy: userId,
            updatedBy: userId,
            updatedAt: new Date(),
          })
          .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));

        // Phase 14 — durable premium adjustment outbox event (same TX as endorsement)
        const adjustment = impact.premiumAdjustment ?? '0';
        const currencyCode = assembled.policy.currencyCode;
        if (decimalIsNonZero(adjustment, currencyCode)) {
          const eventType =
            type.transactionKind === 'CANCELLATION' || decimalIsNegative(adjustment, currencyCode)
              ? decimalIsNegative(adjustment, currencyCode)
                ? 'PREMIUM_ADJUSTED'
                : 'PREMIUM_REFUNDED'
              : 'PREMIUM_ADJUSTED';
          await this.finance.enqueueEventInternal({
            tenantId,
            userId,
            db: dbTx,
            dto: {
              eventType: eventType === 'PREMIUM_REFUNDED' ? 'PREMIUM_ADJUSTED' : eventType,
              sourceModule: 'POLICY_TRANSACTION',
              sourceId: tx.id,
              currencyCode,
              amount: adjustment,
              adjustment,
              idempotencyKey: `PREMIUM_ADJUSTED:POLICY_TRANSACTION:${tx.id}`,
              metadata: {
                policyId,
                transactionKind: type.transactionKind,
                transactionTypeCode: tx.transactionTypeCode,
                product: assembled.product?.code ?? null,
                customerId: assembled.policy.customerId,
                aggregateType: 'POLICY_TRANSACTION',
                aggregateId: tx.id,
              },
            },
          });
        }
      });
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        const again = await this.findTx(tenantId, policyId, transactionId);
        if (again.status === 'EXECUTED') return this.policiesService.getPolicy(policyId);
      }
      throw err;
    }

    if (type.documentGenerationRequired) {
      try {
        const docType =
          type.transactionKind === 'ENDORSEMENT' ? 'ENDORSEMENT_SCHEDULE' : 'POLICY_SCHEDULE';
        await this.policiesService.generateDocument(policyId, { documentType: docType });
      } catch {
        // document generation is best-effort after execute
      }
    }

    // Phase 9 — recalculate reinsurance for the new policy version (previous allocations remain).
    try {
      const again = await this.findTx(tenantId, policyId, transactionId);
      if (again.resultingPolicyVersionId) {
        await this.reinsurance.allocateAfterPolicyVersionChange(policyId, again.resultingPolicyVersionId);
      }
    } catch {
      // reinsurance allocation is best-effort foundation hook
    }

    // Phase 13/14 — commission adjustment / clawback (finance enqueue atomic with commission TX)
    try {
      const adjustment = impact.premiumAdjustment ?? '0';
      if (type.transactionKind === 'CANCELLATION') {
        await this.commission.calculateInternal({
          tenantId,
          userId,
          dto: {
            policyId,
            sourceEvent: 'CANCELLATION',
            transactionType: 'REVERSAL',
            autoPostFinance: true,
          },
        });
      } else if (decimalIsNonZero(adjustment, assembled.policy.currencyCode)) {
        await this.commission.calculateInternal({
          tenantId,
          userId,
          dto: {
            policyId,
            sourceEvent: 'ENDORSEMENT',
            transactionType: 'ADJUSTMENT',
            premiumAdjustment: adjustment,
            autoPostFinance: true,
          },
        });
      }
    } catch {
      // commission is best-effort after endorsement
    }

    await this.audit.write({
      action: 'EXECUTE',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
      metadata: { policyId, version: nextVersionNumber },
    });

    return this.policiesService.getPolicy(policyId);
  }

  // ─── helpers ──────────────────────────────────────────────────────────────

  private async decide(
    policyId: string,
    transactionId: string,
    decision: 'APPROVED' | 'REJECTED',
    dto: DecideDto,
  ) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const tx = await this.findTx(tenantId, policyId, transactionId);
    if (tx.status !== 'APPROVAL_PENDING') {
      throw new AppError('CONFLICT', 'Transaction is not pending approval', 409);
    }
    assertTransactionStatusTransition('APPROVAL_PENDING', decision);

    await this.db
      .update(policyTransactions)
      .set({ status: decision, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(policyTransactions.id, tx.id), eq(policyTransactions.tenantId, tenantId)));
    await this.db
      .update(policyTransactionApprovals)
      .set({
        status: decision,
        decidedBy: userId,
        decidedAt: new Date(),
        notes: dto.notes ?? null,
      })
      .where(
        and(
          eq(policyTransactionApprovals.transactionId, tx.id),
          eq(policyTransactionApprovals.tenantId, tenantId),
          eq(policyTransactionApprovals.status, 'PENDING'),
        ),
      );

    await this.audit.write({
      action: decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
      resourceType: 'POLICY_TRANSACTION',
      resourceId: tx.id,
      result: 'SUCCESS',
    });

    return this.getTransaction(policyId, transactionId);
  }

  private extractCurrentValues(assembled: Awaited<ReturnType<PoliciesService['getPolicy']>>) {
    const fieldValues: Record<string, unknown> = {};
    for (const risk of assembled.risks) {
      Object.assign(fieldValues, risk.fieldValues ?? {});
    }
    const selectedCoverCodes = assembled.covers.filter((c) => c.selected).map((c) => c.coverCode);
    return { fieldValues, selectedCoverCodes };
  }

  private enrichChanges(
    changes: PolicyChangeItem[],
    current: { fieldValues: Record<string, unknown>; selectedCoverCodes: string[] },
  ): PolicyChangeItem[] {
    return changes.map((c) => {
      if (c.fieldKey.startsWith('cover.')) {
        const code = c.fieldKey.slice('cover.'.length);
        const oldSelected = current.selectedCoverCodes.includes(code);
        return { ...c, oldValue: c.oldValue ?? oldSelected };
      }
      return {
        ...c,
        oldValue: c.oldValue ?? current.fieldValues[c.fieldKey] ?? null,
      };
    });
  }

  private computeImpact(
    assembled: Awaited<ReturnType<PoliciesService['getPolicy']>>,
    changes: PolicyChangeItem[],
    recalculationRequired: boolean,
  ) {
    const snap = assembled.policy.snapshot as unknown as PolicyIssuanceSnapshot;
    const current = this.extractCurrentValues(assembled);
    const applied = applyChangesInMemory({
      fieldValues: current.fieldValues,
      selectedCoverCodes: current.selectedCoverCodes,
      changes,
    });

    const previousTotalPayable = String(assembled.policy.totalPayable);
    if (!recalculationRequired) {
      return {
        previousTotalPayable,
        newTotalPayable: previousTotalPayable,
        premiumAdjustment: '0',
        proposedSnapshot: {
          fieldValues: applied.fieldValues,
          selectedCoverCodes: applied.selectedCoverCodes,
          changes,
        },
        calculationTrace: {},
        ruleResult: {},
        requiresApproval: false,
        pricing: null as null | ReturnType<typeof recalculatePremiumImpact>['pricing'],
      };
    }

    const pricingConfig = ((snap.quoteConfigSnapshot as { pricingConfig?: PricingConfig })?.pricingConfig ??
      {}) as PricingConfig;
    const rules = (((snap.quoteConfigSnapshot as { rules?: BusinessRuleDefinition[] })?.rules ??
      []) as BusinessRuleDefinition[]);
    const result = recalculatePremiumImpact({
      currencyCode: assembled.policy.currencyCode,
      fieldValues: applied.fieldValues,
      selectedCoverCodes: applied.selectedCoverCodes,
      pricingConfig,
      rules,
      previousTotalPayable,
      productCode: snap.product?.code,
      lobCode: (snap.quoteConfigSnapshot as { productSnapshot?: { product?: { lobCode?: string } } })
        ?.productSnapshot?.product?.lobCode,
    });

    return {
      previousTotalPayable: result.previousTotalPayable,
      newTotalPayable: result.newTotalPayable,
      premiumAdjustment: result.premiumAdjustment,
      proposedSnapshot: {
        fieldValues: applied.fieldValues,
        selectedCoverCodes: applied.selectedCoverCodes,
        changes,
        totals: {
          totalPremium: result.pricing.totalPremium,
          totalTax: result.pricing.totalTax,
          totalFees: result.pricing.totalFees,
          totalPayable: result.pricing.totalPayable,
        },
      },
      calculationTrace: result.pricing.trace as unknown as Record<string, unknown>,
      ruleResult: result.rules as unknown as Record<string, unknown>,
      requiresApproval: result.rules.outcome === 'REQUIRE_APPROVAL' || result.rules.outcome === 'REFER',
      pricing: result.pricing,
    };
  }

  private async findTx(tenantId: string, policyId: string, transactionId: string) {
    const [row] = await this.db
      .select()
      .from(policyTransactions)
      .where(
        and(
          eq(policyTransactions.id, transactionId),
          eq(policyTransactions.policyId, policyId),
          eq(policyTransactions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) notFound();
    return row;
  }

  private async findType(tenantId: string, code: string) {
    const [row] = await this.db
      .select()
      .from(policyTransactionTypes)
      .where(
        and(
          eq(policyTransactionTypes.code, code),
          eq(policyTransactionTypes.status, 'ACTIVE'),
          or(eq(policyTransactionTypes.tenantId, tenantId), isNull(policyTransactionTypes.tenantId)),
        ),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', `Transaction type ${code} not found`, 404);
    return row;
  }
}
