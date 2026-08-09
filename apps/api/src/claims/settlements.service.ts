import { Inject, Injectable } from '@nestjs/common';
import {
  assertPaymentStatusTransition,
  assertPaymentWithinRemaining,
  buildPaymentIdempotencyKey,
  deriveSettlementPaymentStatus,
  formatPaymentNumber,
  type PaymentStatus,
} from '@insuranex/payment-engine';
import {
  canTransitionClaimStatus,
  type ClaimStatus,
} from '@insuranex/claim-engine';
import {
  allocateSettlementReinsurance,
  assertSettlementStatusTransition,
  calculateSettlement,
  evaluateClaimClosureEligibility,
  type SettlementStatus,
} from '@insuranex/settlement-engine';
import {
  claimAssessments,
  claimCovers,
  claimFinancialEvents,
  claimPayments,
  claimRecoveries,
  claims,
  claimSalvage,
  paymentEvents,
  paymentNumberSequences,
  reinsuranceAllocations,
  settlementApprovals,
  settlementComponents,
  settlementVersions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import {
  currencyScale,
  moneyAdd,
  moneyFromDecimal,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { DocumentsService } from '../documents/documents.service';
import { FinanceService } from '../finance/finance.service';
import type {
  AssessmentDto,
  CreatePaymentDto,
  CreateSettlementDto,
  DecideSettlementDto,
  ProcessPaymentDto,
  RecoveryDto,
  SalvageDto,
} from './settlements.dto';

@Injectable()
export class SettlementsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
    private readonly documentsService: DocumentsService,
  ) {}

  async listSettlements(claimId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const items = await this.db
      .select()
      .from(settlementVersions)
      .where(and(eq(settlementVersions.tenantId, tenantId), eq(settlementVersions.claimId, claimId)))
      .orderBy(desc(settlementVersions.versionNumber));
    return { items };
  }

  async getSettlement(claimId: string, settlementId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const settlement = await this.requireSettlement(tenantId, claimId, settlementId);
    const [components, approvals, payments] = await Promise.all([
      this.db
        .select()
        .from(settlementComponents)
        .where(eq(settlementComponents.settlementVersionId, settlementId))
        .orderBy(asc(settlementComponents.sequence)),
      this.db
        .select()
        .from(settlementApprovals)
        .where(eq(settlementApprovals.settlementVersionId, settlementId))
        .orderBy(desc(settlementApprovals.createdAt)),
      this.db
        .select()
        .from(claimPayments)
        .where(eq(claimPayments.settlementVersionId, settlementId))
        .orderBy(desc(claimPayments.createdAt)),
    ]);
    return { settlement, components, approvals, payments };
  }

  async createSettlement(claimId: string, dto: CreateSettlementDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, claimId);

    const covers = await this.db.select().from(claimCovers).where(eq(claimCovers.claimId, claimId));
    const assessments = await this.db
      .select()
      .from(claimAssessments)
      .where(eq(claimAssessments.claimId, claimId))
      .orderBy(desc(claimAssessments.createdAt))
      .limit(1);
    const recoveries = await this.db.select().from(claimRecoveries).where(eq(claimRecoveries.claimId, claimId));
    const salvageRows = await this.db.select().from(claimSalvage).where(eq(claimSalvage.claimId, claimId));

    const primaryCover = covers[0];
    const claimedAmount = dto.claimedAmount ?? claim.estimatedLoss ?? '0';
    const assessedAmount =
      dto.assessedAmount ??
      assessments[0]?.assessedAmount ??
      claim.assessedAmount ??
      claimedAmount;
    const recoveryAmount =
      dto.recoveryAmount ??
      (() => {
        let sum = moneyZero(claim.currencyCode, currencyScale(claim.currencyCode));
        for (const r of recoveries) {
          sum = moneyAdd(
            sum,
            moneyFromDecimal(String(r.expectedAmount ?? '0'), claim.currencyCode, currencyScale(claim.currencyCode)),
          );
        }
        return moneyToDecimalString(sum);
      })();
    const salvageAmount = dto.salvageAmount ?? salvageRows[0]?.estimatedValue ?? null;

    const calc = calculateSettlement({
      currencyCode: claim.currencyCode,
      claimedAmount,
      assessedAmount,
      coverLimit: dto.coverLimit ?? primaryCover?.limitAmount ?? null,
      sublimit: dto.sublimit ?? null,
      sumInsured: dto.sumInsured ?? null,
      deductibleFixed: dto.deductibleFixed ?? primaryCover?.deductibleAmount ?? claim.deductibleAmount,
      excessAmount: dto.excessAmount ?? null,
      recoveryAmount: recoveryAmount === '0' ? null : recoveryAmount,
      salvageAmount,
      config: {
        applyDepreciation: dto.applyDepreciation ?? Boolean(dto.depreciationPercent),
        applyExcess: dto.applyExcess ?? Boolean(dto.excessAmount),
        applyRecoveries: dto.applyRecoveries ?? recoveryAmount !== '0',
        applySalvage: dto.applySalvage ?? Boolean(salvageAmount),
        deductibleType: dto.deductibleType ?? 'FIXED',
        deductiblePercent: dto.deductiblePercent,
        depreciationPercent: dto.depreciationPercent,
      },
    });

    let riTrace: Record<string, unknown> = {};
    let grossSettlement: string | null = calc.approvedAmount;
    let retentionShare: string | null = null;
    let cededShare: string | null = null;
    const riAllocId = claim.reinsuranceAllocationId;
    if (riAllocId) {
      const [alloc] = await this.db
        .select()
        .from(reinsuranceAllocations)
        .where(eq(reinsuranceAllocations.id, riAllocId))
        .limit(1);
      if (alloc) {
        const ri = allocateSettlementReinsurance({
          currencyCode: claim.currencyCode,
          grossSettlement: calc.approvedAmount,
          retentionRate: alloc.retentionRate,
          cededRate: alloc.cededRate,
        });
        riTrace = ri.trace;
        retentionShare = ri.retention;
        cededShare = ri.ceded;
        grossSettlement = ri.gross;
      }
    }

    const nextVersion = await this.nextSettlementVersion(tenantId, claimId);
    const status: SettlementStatus = calc.requiresApproval ? 'APPROVAL_PENDING' : 'CALCULATED';

    const [row] = await this.db
      .insert(settlementVersions)
      .values({
        tenantId,
        claimId,
        versionNumber: nextVersion,
        status,
        currencyCode: claim.currencyCode,
        claimedAmount: calc.claimedAmount,
        assessedAmount: calc.assessedAmount,
        coverLimit: dto.coverLimit ?? primaryCover?.limitAmount ?? null,
        sublimit: dto.sublimit ?? null,
        sumInsured: dto.sumInsured ?? null,
        deductibleAmount: dto.deductibleFixed ?? primaryCover?.deductibleAmount ?? claim.deductibleAmount,
        excessAmount: dto.excessAmount ?? null,
        depreciationAmount: calc.steps.find((s) => s.code === 'DEPRECIATION')?.delta
          ? calc.steps.find((s) => s.code === 'DEPRECIATION')!.delta.replace('-', '')
          : null,
        recoveryAmount: recoveryAmount === '0' ? null : recoveryAmount,
        salvageAmount,
        approvedAmount: calc.approvedAmount,
        paidAmount: '0',
        outstandingAmount: calc.approvedAmount,
        reason: dto.reason,
        configSnapshot: calc.config as unknown as Record<string, unknown>,
        inputSnapshot: {
          claimedAmount,
          assessedAmount,
          coverLimit: dto.coverLimit ?? primaryCover?.limitAmount,
          claimSnapshot: claim.snapshot,
          policyVersionId: claim.policyVersionId,
        },
        resultSnapshot: { approvedAmount: calc.approvedAmount, steps: calc.steps },
        calculationTrace: calc.trace,
        reinsuranceTrace: riTrace,
        reinsuranceAllocationId: riAllocId,
        grossSettlement,
        retentionShare,
        cededShare,
        createdBy: userId,
      })
      .returning();

    if (!row) throw new AppError('INTERNAL', 'Failed to create settlement', 500);

    if (calc.components.length) {
      await this.db.insert(settlementComponents).values(
        calc.components.map((c) => ({
          tenantId,
          settlementVersionId: row.id,
          componentCode: c.componentCode,
          sequence: c.sequence,
          inputAmount: c.inputAmount,
          outputAmount: c.outputAmount,
          applied: c.applied,
          detail: c.detail,
        })),
      );
    }

    if (status === 'APPROVAL_PENDING') {
      await this.db.insert(settlementApprovals).values({
        tenantId,
        settlementVersionId: row.id,
        claimId,
        status: 'PENDING',
      });
    }

    const claimUpdate: Record<string, unknown> = {
      assessedAmount: calc.assessedAmount,
      versionNumber: claim.versionNumber + 1,
      updatedBy: userId,
      updatedAt: new Date(),
    };
    if (canTransitionClaimStatus(claim.status as ClaimStatus, 'SETTLEMENT_PENDING')) {
      claimUpdate.status = 'SETTLEMENT_PENDING';
    } else if (canTransitionClaimStatus(claim.status as ClaimStatus, 'UNDER_REVIEW')) {
      claimUpdate.status = 'UNDER_REVIEW';
    }
    await this.db
      .update(claims)
      .set(claimUpdate)
      .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)));

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'SETTLEMENT',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { claimId, versionNumber: nextVersion, approvedAmount: calc.approvedAmount },
    });

    return this.getSettlement(claimId, row.id);
  }

  async calculateSettlement(claimId: string, settlementId: string, dto: CreateSettlementDto) {
    // Immutable versions: create a new version rather than mutating CALCULATED/APPROVED
    return this.createSettlement(claimId, {
      ...dto,
      reason: dto.reason ?? `Recalculation from ${settlementId}`,
    });
  }

  async submitSettlement(claimId: string, settlementId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const settlement = await this.requireSettlement(tenantId, claimId, settlementId);
    assertSettlementStatusTransition(settlement.status as SettlementStatus, 'APPROVAL_PENDING');
    const [updated] = await this.db
      .update(settlementVersions)
      .set({ status: 'APPROVAL_PENDING', updatedAt: new Date() })
      .where(and(eq(settlementVersions.id, settlementId), eq(settlementVersions.tenantId, tenantId)))
      .returning();
    await this.db.insert(settlementApprovals).values({
      tenantId,
      settlementVersionId: settlementId,
      claimId,
      status: 'PENDING',
    });
    await this.audit.write({
      action: 'SUBMIT',
      resourceType: 'SETTLEMENT',
      resourceId: settlementId,
      result: 'SUCCESS',
      metadata: { claimId, actor: userId },
    });
    return { settlement: updated };
  }

  async approveSettlement(claimId: string, settlementId: string, dto: DecideSettlementDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const settlement = await this.requireSettlement(tenantId, claimId, settlementId);
    assertSettlementStatusTransition(settlement.status as SettlementStatus, 'APPROVED');
    const now = new Date();
    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(settlementVersions)
        .set({
          status: 'APPROVED',
          approvedBy: userId,
          approvedAt: now,
          outstandingAmount: settlement.approvedAmount,
          updatedAt: now,
        })
        .where(and(eq(settlementVersions.id, settlementId), eq(settlementVersions.tenantId, tenantId)))
        .returning();

      await tx.insert(settlementApprovals).values({
        tenantId,
        settlementVersionId: settlementId,
        claimId,
        status: 'APPROVED',
        decidedBy: userId,
        decidedAt: now,
        notes: dto.notes,
      });

      await tx
        .update(claims)
        .set({
          approvedSettlementAmount: settlement.approvedAmount,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)));

      await this.emitFinanceEvent({
        tenantId,
        claimId,
        eventType: 'SETTLEMENT_APPROVED',
        settlementVersionId: settlementId,
        actorUserId: userId,
        currencyCode: settlement.currencyCode,
        amount: String(settlement.approvedAmount),
        payload: { approvedAmount: settlement.approvedAmount, currencyCode: settlement.currencyCode },
        db: tx,
      });

      return row;
    });

    await this.audit.write({
      action: 'APPROVE',
      resourceType: 'SETTLEMENT',
      resourceId: settlementId,
      result: 'SUCCESS',
      metadata: { claimId },
    });

    // Phase 16 — settlement letter when CLAIM_SETTLEMENT template is published (best-effort)
    try {
      await this.documentsService.enqueueGeneration({
        tenantId,
        userId,
        dto: {
          documentTypeCode: 'CLAIM_SETTLEMENT',
          sourceType: 'SETTLEMENT',
          sourceId: settlementId,
          sourceVersionId: settlementId,
          sync: process.env.DOCUMENT_GENERATION_SYNC !== 'false',
        },
      });
    } catch {
      // document generation is best-effort when template not published
    }

    return { settlement: updated };
  }

  async rejectSettlement(claimId: string, settlementId: string, dto: DecideSettlementDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const settlement = await this.requireSettlement(tenantId, claimId, settlementId);
    assertSettlementStatusTransition(settlement.status as SettlementStatus, 'REJECTED');
    const now = new Date();
    const [updated] = await this.db
      .update(settlementVersions)
      .set({ status: 'REJECTED', updatedAt: now })
      .where(and(eq(settlementVersions.id, settlementId), eq(settlementVersions.tenantId, tenantId)))
      .returning();
    await this.db.insert(settlementApprovals).values({
      tenantId,
      settlementVersionId: settlementId,
      claimId,
      status: 'REJECTED',
      decidedBy: userId,
      decidedAt: now,
      notes: dto.notes,
    });
    await this.audit.write({
      action: 'REJECT',
      resourceType: 'SETTLEMENT',
      resourceId: settlementId,
      result: 'SUCCESS',
      metadata: { claimId },
    });
    return { settlement: updated };
  }

  async listPayments(claimId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const items = await this.db
      .select()
      .from(claimPayments)
      .where(and(eq(claimPayments.tenantId, tenantId), eq(claimPayments.claimId, claimId)))
      .orderBy(desc(claimPayments.createdAt));
    return { items };
  }

  async getPayment(claimId: string, paymentId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const payment = await this.requirePayment(tenantId, claimId, paymentId);
    const events = await this.db
      .select()
      .from(paymentEvents)
      .where(eq(paymentEvents.paymentId, paymentId))
      .orderBy(asc(paymentEvents.createdAt));
    return { payment, events };
  }

  async createPayment(claimId: string, dto: CreatePaymentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const settlement = await this.requireSettlement(tenantId, claimId, dto.settlementVersionId);

    if (!['APPROVED', 'PARTIALLY_PAID'].includes(settlement.status)) {
      throw new AppError('CONFLICT', 'Settlement must be approved before payment', 409);
    }

    const idempotencyKey = buildPaymentIdempotencyKey({
      settlementVersionId: settlement.id,
      clientKey: dto.idempotencyKey,
      amount: dto.amount,
    });

    const [existing] = await this.db
      .select()
      .from(claimPayments)
      .where(and(eq(claimPayments.tenantId, tenantId), eq(claimPayments.idempotencyKey, idempotencyKey)))
      .limit(1);
    if (existing) return this.getPayment(claimId, existing.id);

    const payment = await this.db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(settlementVersions)
        .where(and(eq(settlementVersions.id, settlement.id), eq(settlementVersions.tenantId, tenantId)))
        .for('update')
        .limit(1);
      if (!locked) throw new AppError('NOT_FOUND', 'Settlement not found', 404);

      try {
        assertPaymentWithinRemaining({
          currencyCode: locked.currencyCode,
          approvedAmount: locked.approvedAmount,
          alreadyPaidAmount: locked.paidAmount,
          requestAmount: dto.amount,
        });
      } catch {
        throw new AppError(
          'PAYMENT_AMOUNT_EXCEEDS_REMAINING',
          'Payment amount exceeds remaining settlement balance',
          409,
        );
      }

      const paymentNumber = await this.allocatePaymentNumber(tx, tenantId);
      const [created] = await tx
        .insert(claimPayments)
        .values({
          tenantId,
          claimId,
          settlementVersionId: settlement.id,
          paymentNumber,
          idempotencyKey,
          status: 'APPROVAL_PENDING',
          currencyCode: settlement.currencyCode,
          amount: dto.amount,
          payeeRef: dto.payeeRef,
          requestedBy: userId,
        })
        .returning();
      if (!created) throw new AppError('INTERNAL', 'Failed to create payment', 500);

      await tx.insert(paymentEvents).values({
        tenantId,
        paymentId: created.id,
        claimId,
        eventType: 'CREATED',
        message: 'Payment requested',
        actorUserId: userId,
      });

      const [bumped] = await tx
        .update(settlementVersions)
        .set({ paymentLockVersion: locked.paymentLockVersion + 1, updatedAt: new Date() })
        .where(
          and(
            eq(settlementVersions.id, settlement.id),
            eq(settlementVersions.tenantId, tenantId),
            eq(settlementVersions.paymentLockVersion, locked.paymentLockVersion),
          ),
        )
        .returning();
      if (!bumped) {
        throw new AppError('PAYMENT_AMOUNT_EXCEEDS_REMAINING', 'Concurrent payment conflict', 409);
      }

      return created;
    });

    await this.emitFinanceEvent({
      tenantId,
      claimId,
      eventType: 'PAYMENT_REQUESTED',
      settlementVersionId: settlement.id,
      paymentId: payment.id,
      actorUserId: userId,
      payload: { amount: dto.amount, paymentNumber: payment.paymentNumber },
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'PAYMENT',
      resourceId: payment.id,
      result: 'SUCCESS',
      metadata: { claimId, amount: dto.amount },
    });

    return this.getPayment(claimId, payment.id);
  }

  async approvePayment(claimId: string, paymentId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const payment = await this.requirePayment(tenantId, claimId, paymentId);
    assertPaymentStatusTransition(payment.status as PaymentStatus, 'APPROVED');
    const [updated] = await this.db
      .update(claimPayments)
      .set({ status: 'APPROVED', approvedBy: userId, updatedAt: new Date() })
      .where(and(eq(claimPayments.id, paymentId), eq(claimPayments.tenantId, tenantId)))
      .returning();
    await this.db.insert(paymentEvents).values({
      tenantId,
      paymentId,
      claimId,
      eventType: 'APPROVED',
      actorUserId: userId,
    });
    await this.audit.write({
      action: 'APPROVE',
      resourceType: 'PAYMENT',
      resourceId: paymentId,
      result: 'SUCCESS',
      metadata: { claimId },
    });
    return { payment: updated };
  }

  async processPayment(claimId: string, paymentId: string, dto: ProcessPaymentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const payment = await this.requirePayment(tenantId, claimId, paymentId);
    if (!['APPROVED', 'PROCESSING'].includes(payment.status)) {
      throw new AppError('CONFLICT', 'Payment must be approved before processing', 409);
    }

    if (payment.status === 'APPROVED') {
      assertPaymentStatusTransition('APPROVED', 'PROCESSING');
      await this.db
        .update(claimPayments)
        .set({ status: 'PROCESSING', updatedAt: new Date() })
        .where(and(eq(claimPayments.id, paymentId), eq(claimPayments.tenantId, tenantId)));
      await this.db.insert(paymentEvents).values({
        tenantId,
        paymentId,
        claimId,
        eventType: 'PROCESSING',
        actorUserId: userId,
      });
    }

    if (!dto.succeed) {
      assertPaymentStatusTransition('PROCESSING', 'FAILED');
      const [failed] = await this.db
        .update(claimPayments)
        .set({
          status: 'FAILED',
          failureReason: dto.failureReason ?? 'Processing failed',
          processedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(claimPayments.id, paymentId), eq(claimPayments.tenantId, tenantId)))
        .returning();
      await this.db.insert(paymentEvents).values({
        tenantId,
        paymentId,
        claimId,
        eventType: 'FAILED',
        message: dto.failureReason,
        actorUserId: userId,
      });
      await this.emitFinanceEvent({
        tenantId,
        claimId,
        eventType: 'PAYMENT_FAILED',
        settlementVersionId: payment.settlementVersionId,
        paymentId,
        actorUserId: userId,
        payload: { failureReason: dto.failureReason },
      });
      await this.audit.write({
        action: 'UPDATE',
        resourceType: 'PAYMENT',
        resourceId: paymentId,
        result: 'FAILURE',
        metadata: { claimId },
      });
      return { payment: failed };
    }

    const { moneyFromDecimal, moneyAdd, moneySub, moneyToDecimalString, moneyZero } = await import(
      '@insuranex/rating-engine'
    );

    const result = await this.db.transaction(async (tx) => {
      const [srow] = await tx
        .select()
        .from(settlementVersions)
        .where(
          and(
            eq(settlementVersions.id, payment.settlementVersionId),
            eq(settlementVersions.tenantId, tenantId),
          ),
        )
        .for('update')
        .limit(1);
      if (!srow) throw new AppError('NOT_FOUND', 'Settlement not found', 404);

      try {
        assertPaymentWithinRemaining({
          currencyCode: srow.currencyCode,
          approvedAmount: srow.approvedAmount,
          alreadyPaidAmount: srow.paidAmount,
          requestAmount: payment.amount,
        });
      } catch {
        throw new AppError(
          'PAYMENT_AMOUNT_EXCEEDS_REMAINING',
          'Payment amount exceeds remaining settlement balance',
          409,
        );
      }

      const scale = srow.currencyCode.toUpperCase() === 'VND' ? 0 : 2;
      const newPaid = moneyAdd(
        moneyFromDecimal(srow.paidAmount, srow.currencyCode, scale),
        moneyFromDecimal(payment.amount, srow.currencyCode, scale),
      );
      const outstanding = moneySub(
        moneyFromDecimal(srow.approvedAmount, srow.currencyCode, scale),
        newPaid,
      );
      const paidStr = moneyToDecimalString(newPaid);
      const outstandingStr = moneyToDecimalString(outstanding);
      const nextStatus = deriveSettlementPaymentStatus({
        currencyCode: srow.currencyCode,
        approvedAmount: srow.approvedAmount,
        paidAmount: paidStr,
      });

      await tx
        .update(settlementVersions)
        .set({
          paidAmount: paidStr,
          outstandingAmount: outstandingStr,
          status: nextStatus,
          paymentLockVersion: srow.paymentLockVersion + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(settlementVersions.id, payment.settlementVersionId),
            eq(settlementVersions.tenantId, tenantId),
          ),
        );

      const [success] = await tx
        .update(claimPayments)
        .set({
          status: 'SUCCESS',
          processedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(claimPayments.id, paymentId), eq(claimPayments.tenantId, tenantId)))
        .returning();

      await tx.insert(paymentEvents).values({
        tenantId,
        paymentId,
        claimId,
        eventType: 'SUCCESS',
        actorUserId: userId,
      });

      const successPayments = await tx
        .select({ amount: claimPayments.amount })
        .from(claimPayments)
        .where(and(eq(claimPayments.claimId, claimId), eq(claimPayments.status, 'SUCCESS')));
      const totalPaidCorrect = moneyToDecimalString(
        successPayments.reduce(
          (acc, p) => moneyAdd(acc, moneyFromDecimal(p.amount, srow.currencyCode, scale)),
          moneyZero(srow.currencyCode, scale),
        ),
      );

      await tx
        .update(claims)
        .set({
          paidAmount: totalPaidCorrect,
          approvedSettlementAmount: srow.approvedAmount,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)));

      await this.emitFinanceEvent({
        tenantId,
        claimId,
        eventType: 'PAYMENT_SUCCESS',
        settlementVersionId: payment.settlementVersionId,
        paymentId,
        actorUserId: userId,
        currencyCode: payment.currencyCode,
        amount: String(payment.amount),
        payload: { amount: payment.amount },
        db: tx,
      });

      return success;
    });

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'PAYMENT',
      resourceId: paymentId,
      result: 'SUCCESS',
      metadata: { claimId },
    });

    return { payment: result };
  }

  async recordAssessment(claimId: string, dto: AssessmentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, claimId);
    const [row] = await this.db
      .insert(claimAssessments)
      .values({
        tenantId,
        claimId,
        status: 'COMPLETED',
        assessorRole: dto.assessorRole ?? 'INTERNAL_HANDLER',
        assessorUserId: userId,
        summary: dto.summary,
        assessedAmount: dto.assessedAmount,
        assessmentDate: new Date(),
        completedAt: new Date(),
        startedAt: new Date(),
      })
      .returning();
    await this.db
      .update(claims)
      .set({ assessedAmount: dto.assessedAmount, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)));
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'CLAIM_ASSESSMENT',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { claimId, assessedAmount: dto.assessedAmount },
    });
    return { assessment: row };
  }

  async addRecovery(claimId: string, dto: RecoveryDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, claimId);
    const [row] = await this.db
      .insert(claimRecoveries)
      .values({
        tenantId,
        claimId,
        recoveryType: dto.recoveryType,
        expectedAmount: dto.expectedAmount,
        currencyCode: claim.currencyCode,
        notes: dto.notes,
        createdBy: userId,
      })
      .returning();
    await this.emitFinanceEvent({
      tenantId,
      claimId,
      eventType: 'RECOVERY_RECORDED',
      actorUserId: userId,
      payload: { expectedAmount: dto.expectedAmount, recoveryType: dto.recoveryType },
    });
    return { recovery: row };
  }

  async addSalvage(claimId: string, dto: SalvageDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, claimId);
    const [row] = await this.db
      .insert(claimSalvage)
      .values({
        tenantId,
        claimId,
        estimatedValue: dto.estimatedValue,
        currencyCode: claim.currencyCode,
        notes: dto.notes,
        createdBy: userId,
      })
      .returning();
    return { salvage: row };
  }

  async closureEligibility(claimId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, claimId);
    const settlements = await this.db
      .select()
      .from(settlementVersions)
      .where(and(eq(settlementVersions.tenantId, tenantId), eq(settlementVersions.claimId, claimId)));
    const pendingPayments = await this.db
      .select()
      .from(claimPayments)
      .where(
        and(
          eq(claimPayments.claimId, claimId),
          inArray(claimPayments.status, ['REQUESTED', 'APPROVAL_PENDING', 'APPROVED', 'PROCESSING']),
        ),
      );

    const outstanding = settlements
      .filter((s) => !['CANCELLED', 'REJECTED'].includes(s.status))
      .reduce((acc, s) => {
        const m = moneyFromDecimal(
          String(s.outstandingAmount ?? '0'),
          claim.currencyCode,
          currencyScale(claim.currencyCode),
        );
        return acc + m.minor;
      }, 0n);

    return evaluateClaimClosureEligibility({
      settlementStatuses: settlements.map((s) => s.status as SettlementStatus),
      pendingPaymentStatuses: pendingPayments.map((p) => p.status),
      outstandingMinorTotal: outstanding,
    });
  }

  async closeClaim(claimId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, claimId);
    const eligibility = await this.closureEligibility(claimId);
    if (!eligibility.eligible) {
      throw new AppError('CONFLICT', `Claim not eligible for closure: ${eligibility.reasons.join(',')}`, 409);
    }
    const [updated] = await this.db
      .update(claims)
      .set({ status: 'CLOSED', updatedBy: userId, updatedAt: new Date(), versionNumber: claim.versionNumber + 1 })
      .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'CLAIM',
      resourceId: claimId,
      result: 'SUCCESS',
      metadata: { status: 'CLOSED' },
    });
    return { claim: updated, eligibility };
  }

  private async nextSettlementVersion(tenantId: string, claimId: string): Promise<number> {
    const [latest] = await this.db
      .select({ versionNumber: settlementVersions.versionNumber })
      .from(settlementVersions)
      .where(and(eq(settlementVersions.tenantId, tenantId), eq(settlementVersions.claimId, claimId)))
      .orderBy(desc(settlementVersions.versionNumber))
      .limit(1);
    return (latest?.versionNumber ?? 0) + 1;
  }

  private async allocatePaymentNumber(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any,
    tenantId: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const [seq] = await tx
      .select()
      .from(paymentNumberSequences)
      .where(eq(paymentNumberSequences.tenantId, tenantId))
      .for('update')
      .limit(1);
    if (!seq) {
      throw new AppError('INTERNAL', 'Payment number sequence not seeded', 500);
    }
    let next = seq.lastSequence + 1;
    let yearKey = seq.yearKey ?? year;
    if (seq.includeYear && yearKey !== year) {
      next = 1;
      yearKey = year;
    }
    await tx
      .update(paymentNumberSequences)
      .set({ lastSequence: next, yearKey, updatedAt: new Date() })
      .where(and(eq(paymentNumberSequences.id, seq.id), eq(paymentNumberSequences.tenantId, tenantId)));
    return formatPaymentNumber(
      {
        prefix: seq.prefix,
        includeYear: seq.includeYear,
        padding: seq.padding,
        lastSequence: next,
        channelCode: seq.channelCode,
      },
      next,
      yearKey,
    );
  }

  private async emitFinanceEvent(args: {
    tenantId: string;
    claimId: string;
    eventType: string;
    settlementVersionId?: string;
    paymentId?: string;
    actorUserId?: string | null;
    payload: Record<string, unknown>;
    currencyCode?: string;
    amount?: string;
    /** When provided, claim financial event + GL outbox enqueue share this transaction. */
    db?: Parameters<Parameters<Database['transaction']>[0]>[0] | Database;
  }) {
    const executor = args.db ?? this.db;
    await executor.insert(claimFinancialEvents).values({
      tenantId: args.tenantId,
      claimId: args.claimId,
      eventType: args.eventType,
      settlementVersionId: args.settlementVersionId,
      paymentId: args.paymentId,
      actorUserId: args.actorUserId ?? null,
      payload: args.payload,
    });

    const glMap: Record<string, string> = {
      SETTLEMENT_APPROVED: 'CLAIM_SETTLEMENT_APPROVED',
      PAYMENT_REQUESTED: 'CLAIM_PAYMENT_REQUESTED',
      PAYMENT_SUCCESS: 'CLAIM_PAYMENT_SUCCESS',
      PAYMENT_FAILED: 'CLAIM_PAYMENT_FAILED',
      RECOVERY_RECORDED: 'RECOVERY_RECORDED',
    };
    const glType = glMap[args.eventType];
    // Payment failure must not post successful payment accounting; REQUESTED/FAILED are events only.
    if (!glType || glType === 'CLAIM_PAYMENT_REQUESTED' || glType === 'CLAIM_PAYMENT_FAILED') {
      return;
    }
    if (glType === 'RECOVERY_RECORDED') return;

    const amount =
      args.amount ??
      (typeof args.payload.approvedAmount === 'string'
        ? args.payload.approvedAmount
        : typeof args.payload.amount === 'string'
          ? args.payload.amount
          : null);
    if (!amount || !args.currencyCode) return;

    const sourceId = args.paymentId ?? args.settlementVersionId ?? args.claimId;
    await this.finance.enqueueEventInternal({
      tenantId: args.tenantId,
      userId: args.actorUserId,
      db: executor,
      dto: {
        eventType: glType,
        sourceModule: 'CLAIM',
        sourceId,
        currencyCode: args.currencyCode,
        amount,
        idempotencyKey: `${glType}:CLAIM:${sourceId}`,
        metadata: {
          claimId: args.claimId,
          settlementVersionId: args.settlementVersionId,
          paymentId: args.paymentId,
          aggregateType: 'CLAIM',
          aggregateId: args.claimId,
          ...args.payload,
        },
      },
    });
  }

  private async requireClaim(tenantId: string, claimId: string) {
    const [row] = await this.db
      .select()
      .from(claims)
      .where(and(eq(claims.id, claimId), eq(claims.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Claim not found', 404);
    return row;
  }

  private async requireSettlement(tenantId: string, claimId: string, settlementId: string) {
    const [row] = await this.db
      .select()
      .from(settlementVersions)
      .where(
        and(
          eq(settlementVersions.id, settlementId),
          eq(settlementVersions.claimId, claimId),
          eq(settlementVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Settlement not found', 404);
    return row;
  }

  private async requirePayment(tenantId: string, claimId: string, paymentId: string) {
    const [row] = await this.db
      .select()
      .from(claimPayments)
      .where(
        and(eq(claimPayments.id, paymentId), eq(claimPayments.claimId, claimId), eq(claimPayments.tenantId, tenantId)),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Payment not found', 404);
    return row;
  }
}
