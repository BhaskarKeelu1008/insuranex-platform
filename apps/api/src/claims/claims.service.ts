import { Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import {
  assertClaimStatusTransition,
  assertOptimisticClaimVersion,
  buildFnolKey,
  computeReserveAdjustment,
  formatClaimNumber,
  type ClaimStatus,
} from '@insuranex/claim-engine';
import { verifyCoverage, type CoverageResultCode } from '@insuranex/coverage-engine';
import {
  LocalDevelopmentStorage,
  type DocumentStorage,
} from '@insuranex/document-engine';
import {
  claimApprovals,
  claimAssignments,
  claimAssessments,
  claimCovers,
  claimDocuments,
  claimEvents,
  claimNotes,
  claimNumberSequences,
  claimReserves,
  claimReserveTransactions,
  claimRisks,
  claims,
  policies,
  policyCovers,
  policyRisks,
  policyVersions,
  reinsuranceAllocations,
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
import { DATABASE } from '../database/database.tokens';
import { DocumentsService } from '../documents/documents.service';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  AssignDto,
  DecideDto,
  DocumentDto,
  FnolDto,
  NoteDto,
  ReserveDto,
  UpdateClaimDto,
} from './claims.dto';

@Injectable()
export class ClaimsService {
  private readonly storage: DocumentStorage;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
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

  async listClaims(query?: { page?: string | number; pageSize?: string | number }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const where = eq(claims.tenantId, tenantId);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(claims)
      .where(where);
    const items = await this.db
      .select()
      .from(claims)
      .where(where)
      .orderBy(desc(claims.createdAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getClaim(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, id);
    const [risks, covers, events, notes, documents, reserve, reserveTx, assignments, assessments, approvals] =
      await Promise.all([
        this.db.select().from(claimRisks).where(eq(claimRisks.claimId, id)).orderBy(asc(claimRisks.sequence)),
        this.db.select().from(claimCovers).where(eq(claimCovers.claimId, id)),
        this.db.select().from(claimEvents).where(eq(claimEvents.claimId, id)).orderBy(asc(claimEvents.createdAt)),
        this.db.select().from(claimNotes).where(eq(claimNotes.claimId, id)).orderBy(desc(claimNotes.createdAt)),
        this.db.select().from(claimDocuments).where(eq(claimDocuments.claimId, id)).orderBy(desc(claimDocuments.uploadedAt)),
        this.db.select().from(claimReserves).where(eq(claimReserves.claimId, id)).limit(1),
        this.db
          .select()
          .from(claimReserveTransactions)
          .where(eq(claimReserveTransactions.claimId, id))
          .orderBy(desc(claimReserveTransactions.createdAt)),
        this.db.select().from(claimAssignments).where(eq(claimAssignments.claimId, id)).orderBy(desc(claimAssignments.assignedAt)),
        this.db.select().from(claimAssessments).where(eq(claimAssessments.claimId, id)).orderBy(desc(claimAssessments.createdAt)),
        this.db.select().from(claimApprovals).where(eq(claimApprovals.claimId, id)).orderBy(desc(claimApprovals.createdAt)),
      ]);

    const [policy] = await this.db.select().from(policies).where(eq(policies.id, claim.policyId)).limit(1);

    return {
      claim,
      policy: policy ?? null,
      risks,
      covers,
      timeline: events,
      notes,
      documents,
      reserve: reserve[0] ?? null,
      reserveHistory: reserveTx,
      assignments,
      assessments,
      approvals,
    };
  }

  async submitFnol(dto: FnolDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await assertTenantCanTransact(this.db, tenantId);
    const lossDate = new Date(dto.lossDate);
    const fnolKey = buildFnolKey({
      policyId: dto.policyId,
      lossDateIso: lossDate.toISOString(),
      lossType: dto.lossType,
      estimatedLoss: dto.estimatedLoss,
      clientKey: dto.idempotencyKey,
    });

    const existing = await this.db
      .select()
      .from(claims)
      .where(and(eq(claims.tenantId, tenantId), eq(claims.fnolKey, fnolKey)))
      .limit(1);
    if (existing[0]) {
      return this.getClaim(existing[0].id);
    }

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
    if (!version) throw new AppError('NOT_FOUND', 'Policy version not found', 404);

    const allRisks = await this.db
      .select()
      .from(policyRisks)
      .where(eq(policyRisks.policyVersionId, version.id))
      .orderBy(asc(policyRisks.sequence));
    const selectedRisks =
      dto.policyRiskIds.length > 0
        ? allRisks.filter((r) => dto.policyRiskIds.includes(r.id))
        : allRisks.slice(0, 1);
    if (!selectedRisks.length) throw new AppError('VALIDATION_FAILED', 'No policy risk for claim', 400);

    const allCovers = await this.db
      .select()
      .from(policyCovers)
      .where(and(eq(policyCovers.policyVersionId, version.id), eq(policyCovers.selected, true)));
    const selectedCovers = allCovers.filter((c) => dto.coverCodes.includes(c.coverCode));
    if (!selectedCovers.length) {
      throw new AppError('VALIDATION_FAILED', 'No matching selected covers', 400);
    }

    const snap = policy.snapshot as {
      product?: { code?: string };
      quoteConfigSnapshot?: { productSnapshot?: { product?: { lobCode?: string } }; rules?: unknown[] };
    };
    const productCode = snap.product?.code;
    const lobCode = snap.quoteConfigSnapshot?.productSnapshot?.product?.lobCode;
    const sumInsured = String(
      (selectedRisks[0]?.fieldValues as Record<string, unknown>)?.['risk.sumInsured'] ??
        (selectedRisks[0]?.fieldValues as Record<string, unknown>)?.['vehicle.value'] ??
        (selectedRisks[0]?.fieldValues as Record<string, unknown>)?.['drone.value'] ??
        (selectedRisks[0]?.fieldValues as Record<string, unknown>)?.['property.buildingValue'] ??
        '0',
    );

    const coverage = verifyCoverage({
      policy: {
        policyStatus: policy.status,
        effectiveFrom: policy.effectiveFrom,
        effectiveTo: policy.effectiveTo,
        lossDate,
        currencyCode: policy.currencyCode,
        productCode,
        lobCode,
      },
      covers: selectedCovers.map((c) => ({
        coverCode: c.coverCode,
        selected: c.selected,
        mandatory: c.mandatory,
        limitAmount: c.limitAmount,
        deductibleAmount: c.deductibleAmount,
        sumInsured,
        claimedAmount: dto.estimatedLoss,
      })),
      riskPresent: selectedRisks.length > 0,
      lossType: dto.lossType,
    });

    const [riAlloc] = await this.db
      .select()
      .from(reinsuranceAllocations)
      .where(
        and(
          eq(reinsuranceAllocations.tenantId, tenantId),
          eq(reinsuranceAllocations.policyId, policy.id),
          eq(reinsuranceAllocations.policyVersionId, version.id),
          eq(reinsuranceAllocations.status, 'ACTIVE'),
        ),
      )
      .limit(1);

    const initialStatus: ClaimStatus =
      coverage.overall === 'REFER' ? 'REFERRED' : dto.register ? 'REGISTERED' : 'FNOL';
    const eligibleTotal = coverage.covers.find((c) => c.eligibleAmount)?.eligibleAmount ?? '0';
    const deductible = coverage.covers.find((c) => c.deductibleAmount)?.deductibleAmount ?? null;

    let claimId = '';
    try {
      await this.db.transaction(async (tx) => {
        const claimNumber = await this.allocateClaimNumber(tx, tenantId);
        const [row] = await tx
          .insert(claims)
          .values({
            tenantId,
            claimNumber,
            fnolKey,
            policyId: policy.id,
            policyVersionId: version.id,
            customerId: policy.customerId,
            claimantDisplayName: dto.claimantDisplayName || policy.customerDisplayName,
            productCode: productCode ?? null,
            lobCode: lobCode ?? null,
            status: initialStatus,
            versionNumber: 1,
            lossDate,
            lossLocation: dto.lossLocation ?? null,
            lossType: dto.lossType ?? null,
            lossDescription: dto.lossDescription ?? null,
            currencyCode: policy.currencyCode,
            estimatedLoss: dto.estimatedLoss,
            currentReserve: dto.estimatedLoss,
            deductibleAmount: deductible,
            eligibleAmount: eligibleTotal,
            coverageResult: coverage.overall as CoverageResultCode,
            fraudFlag: 'NORMAL',
            snapshot: {
              policyId: policy.id,
              policyNumber: policy.policyNumber,
              policyVersionId: version.id,
              policyVersionNumber: version.versionNumber,
              productVersionId: policy.productVersionId,
              currencyCode: policy.currencyCode,
              policySnapshot: policy.snapshot,
              versionSnapshot: version.snapshot,
              coverage,
              reinsuranceAllocationId: riAlloc?.id ?? null,
              capturedAt: new Date().toISOString(),
            },
            coverageTrace: coverage.trace,
            fieldValues: dto.fieldValues ?? {},
            reinsuranceAllocationId: riAlloc?.id ?? null,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();
        if (!row) throw new AppError('INTERNAL', 'Failed to create claim', 500);
        claimId = row.id;

        await tx.insert(claimRisks).values(
          selectedRisks.map((r, i) => ({
            tenantId,
            claimId: row.id,
            policyRiskId: r.id,
            riskTypeCode: r.riskTypeCode,
            displayName: r.displayName,
            sequence: i + 1,
            fieldValues: (r.fieldValues ?? {}) as Record<string, unknown>,
            riskSnapshot: (r.riskSnapshot ?? {}) as Record<string, unknown>,
          })),
        );

        await tx.insert(claimCovers).values(
          coverage.covers.map((c) => {
            const pc = selectedCovers.find((x) => x.coverCode === c.coverCode);
            return {
              tenantId,
              claimId: row.id,
              policyCoverId: pc?.id ?? null,
              coverCode: c.coverCode,
              coverageResult: c.result,
              claimedAmount: c.claimedAmount,
              limitAmount: c.limitAmount,
              deductibleAmount: c.deductibleAmount,
              eligibleAmount: c.eligibleAmount,
              coverSnapshot: { ...(pc?.coverSnapshot as object), coverage: c },
            };
          }),
        );

        const [reserve] = await tx
          .insert(claimReserves)
          .values({
            tenantId,
            claimId: row.id,
            currentAmount: dto.estimatedLoss,
            currencyCode: policy.currencyCode,
            reserveVersion: 1,
          })
          .returning();
        if (reserve) {
          await tx.insert(claimReserveTransactions).values({
            tenantId,
            claimId: row.id,
            reserveId: reserve.id,
            oldAmount: '0',
            newAmount: dto.estimatedLoss,
            adjustment: dto.estimatedLoss,
            reason: 'Initial reserve from FNOL',
            reserveVersion: 1,
            actorUserId: userId,
          });
        }

        await tx.insert(claimAssessments).values({
          tenantId,
          claimId: row.id,
          status: 'PENDING',
          assessorRole: 'INTERNAL_HANDLER',
        });

        await this.appendEvent(tx, {
          tenantId,
          claimId: row.id,
          eventType: 'FNOL_RECEIVED',
          messageKey: 'claims.event.FNOL_RECEIVED',
          actorUserId: userId,
        });
        if (initialStatus === 'REGISTERED' || initialStatus === 'REFERRED') {
          await this.appendEvent(tx, {
            tenantId,
            claimId: row.id,
            eventType: 'CLAIM_REGISTERED',
            messageKey: 'claims.event.CLAIM_REGISTERED',
            actorUserId: userId,
          });
        }
        await this.appendEvent(tx, {
          tenantId,
          claimId: row.id,
          eventType: 'COVERAGE_VERIFIED',
          messageKey: 'claims.event.COVERAGE_VERIFIED',
          message: coverage.overall,
          actorUserId: userId,
          metadata: { overall: coverage.overall },
        });
        if (initialStatus === 'REFERRED') {
          await this.appendEvent(tx, {
            tenantId,
            claimId: row.id,
            eventType: 'REFERRED',
            messageKey: 'claims.event.REFERRED',
            actorUserId: userId,
          });
        }

        // Phase 14 — durable claim reserve outbox event (same TX as FNOL)
        if (decimalIsNonZero(dto.estimatedLoss, policy.currencyCode)) {
          await this.finance.enqueueEventInternal({
            tenantId,
            userId,
            db: tx,
            dto: {
              eventType: 'CLAIM_RESERVE_CREATED',
              sourceModule: 'CLAIM',
              sourceId: row.id,
              currencyCode: policy.currencyCode,
              amount: dto.estimatedLoss,
              idempotencyKey: `CLAIM_RESERVE_CREATED:CLAIM:${row.id}`,
              metadata: {
                claimId: row.id,
                policyId: policy.id,
                product: productCode ?? null,
                lob: lobCode ?? null,
                aggregateType: 'CLAIM',
                aggregateId: row.id,
              },
            },
          });
        }
      });
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        const again = await this.db
          .select()
          .from(claims)
          .where(and(eq(claims.tenantId, tenantId), eq(claims.fnolKey, fnolKey)))
          .limit(1);
        if (again[0]) return this.getClaim(again[0].id);
      }
      throw err;
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'CLAIM',
      resourceId: claimId,
      result: 'SUCCESS',
      metadata: { fnol: true, policyId: policy.id },
    });

    // Phase 16 — claim acknowledgement (configured template; best-effort)
    try {
      await this.documentsService.enqueueGeneration({
        tenantId,
        userId,
        dto: {
          documentTypeCode: 'CLAIM_ACKNOWLEDGEMENT',
          sourceType: 'CLAIM',
          sourceId: claimId,
          sync: process.env.DOCUMENT_GENERATION_SYNC !== 'false',
        },
      });
    } catch {
      // document generation is best-effort when template not published
    }

    // Phase 18 — CLAIM_REGISTERED notification
    if (this.notifications && (initialStatus === 'REGISTERED' || initialStatus === 'REFERRED')) {
      try {
        const claim = await this.getClaim(claimId);
        let ownerEmail: string | undefined;
        if (claim.claim.createdBy) {
          const [u] = await this.db
            .select({ email: users.email })
            .from(users)
            .where(eq(users.id, claim.claim.createdBy))
            .limit(1);
          ownerEmail = u?.email;
        }
        await this.notifications.publishInternal({
          tenantId,
          eventCode: 'CLAIM_REGISTERED',
          resourceType: 'CLAIM',
          resourceId: claimId,
          idempotencyKey: `CLAIM_REGISTERED:${claimId}`,
          createdBy: userId,
          context: {
            ownerUserId: claim.claim.createdBy ?? userId,
            ownerUserEmail: ownerEmail,
            recipientUserId: claim.claim.createdBy ?? userId,
            claim: {
              claimNumber: claim.claim.claimNumber,
              status: claim.claim.status,
              lossDate: claim.claim.lossDate,
            },
            notification: {
              title: 'Claim registered',
              message: `Claim ${claim.claim.claimNumber} registered`,
              eventCode: 'CLAIM_REGISTERED',
            },
            action: { label: 'Open claim', routeKey: 'claim.detail' },
            route: { key: 'claim.detail', params: { resourceId: claimId } },
          },
        });
      } catch {
        // best-effort
      }
    }

    return this.getClaim(claimId);
  }

  async updateClaim(id: string, dto: UpdateClaimDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, id);
    if (dto.expectedVersion != null) {
      try {
        assertOptimisticClaimVersion({
          expectedVersion: dto.expectedVersion,
          currentVersion: claim.versionNumber,
        });
      } catch {
        throw new AppError('CLAIM_VERSION_CHANGED', 'Claim version changed', 409);
      }
    }
    if (['CLOSED', 'REJECTED'].includes(claim.status)) {
      throw new AppError('CONFLICT', 'Claim cannot be edited in current status', 409);
    }

    await this.db
      .update(claims)
      .set({
        lossDescription: dto.lossDescription === undefined ? claim.lossDescription : dto.lossDescription,
        lossLocation: dto.lossLocation === undefined ? claim.lossLocation : dto.lossLocation,
        fieldValues: dto.fieldValues ?? claim.fieldValues,
        versionNumber: claim.versionNumber + 1,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId), eq(claims.versionNumber, claim.versionNumber)));

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'CLAIM',
      resourceId: id,
      result: 'SUCCESS',
    });
    return this.getClaim(id);
  }

  async verifyCoverage(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const detail = await this.getClaim(id);
    const claim = detail.claim;
    const [policy] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.id, claim.policyId), eq(policies.tenantId, tenantId)))
      .limit(1);
    if (!policy) throw new AppError('NOT_FOUND', 'Policy not found', 404);

    const coverage = verifyCoverage({
      policy: {
        policyStatus: policy.status,
        effectiveFrom: policy.effectiveFrom,
        effectiveTo: policy.effectiveTo,
        lossDate: claim.lossDate,
        currencyCode: claim.currencyCode,
        productCode: claim.productCode ?? undefined,
        lobCode: claim.lobCode ?? undefined,
      },
      covers: detail.covers.map((c) => ({
        coverCode: c.coverCode,
        selected: true,
        claimedAmount: String(c.claimedAmount),
        limitAmount: c.limitAmount,
        deductibleAmount: c.deductibleAmount,
      })),
      riskPresent: detail.risks.length > 0,
      lossType: claim.lossType,
    });

    await this.db
      .update(claims)
      .set({
        coverageResult: coverage.overall,
        coverageTrace: coverage.trace,
        eligibleAmount: coverage.covers.find((c) => c.eligibleAmount)?.eligibleAmount ?? claim.eligibleAmount,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId)));

    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: 'COVERAGE_VERIFIED',
      messageKey: 'claims.event.COVERAGE_VERIFIED',
      message: coverage.overall,
      actorUserId: userId,
      metadata: { overall: coverage.overall },
    });

    await this.audit.write({
      action: 'VALIDATE',
      resourceType: 'CLAIM',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { coverage: coverage.overall },
    });

    return { coverage, claim: await this.getClaim(id) };
  }

  async updateReserve(id: string, dto: ReserveDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, id);
    try {
      assertOptimisticClaimVersion({
        expectedVersion: dto.expectedVersion,
        currentVersion: claim.versionNumber,
      });
    } catch {
      throw new AppError('CLAIM_VERSION_CHANGED', 'Claim version changed; refresh and retry', 409);
    }

    const [reserve] = await this.db.select().from(claimReserves).where(eq(claimReserves.claimId, id)).limit(1);
    if (!reserve) throw new AppError('NOT_FOUND', 'Reserve not found', 404);

    const adj = computeReserveAdjustment({
      currencyCode: claim.currencyCode,
      oldAmount: String(reserve.currentAmount),
      newAmount: dto.amount,
    });
    const nextReserveVersion = reserve.reserveVersion + 1;

    const updated = await this.db.transaction(async (tx) => {
      const [claimUpdate] = await tx
        .update(claims)
        .set({
          currentReserve: dto.amount,
          versionNumber: claim.versionNumber + 1,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId), eq(claims.versionNumber, claim.versionNumber)))
        .returning();
      if (!claimUpdate) throw new AppError('CLAIM_VERSION_CHANGED', 'Claim version changed', 409);

      await tx
        .update(claimReserves)
        .set({
          currentAmount: dto.amount,
          reserveVersion: nextReserveVersion,
          updatedAt: new Date(),
        })
        .where(and(eq(claimReserves.id, reserve.id), eq(claimReserves.tenantId, tenantId)));

      await tx.insert(claimReserveTransactions).values({
        tenantId,
        claimId: id,
        reserveId: reserve.id,
        oldAmount: String(reserve.currentAmount),
        newAmount: dto.amount,
        adjustment: adj.adjustment,
        reason: dto.reason ?? null,
        reserveVersion: nextReserveVersion,
        actorUserId: userId,
      });

      await this.appendEvent(tx, {
        tenantId,
        claimId: id,
        eventType: 'RESERVE_CHANGED',
        messageKey: 'claims.event.RESERVE_CHANGED',
        actorUserId: userId,
        metadata: { oldAmount: reserve.currentAmount, newAmount: dto.amount, adjustment: adj.adjustment },
      });

      if (decimalIsNonZero(adj.adjustment, claim.currencyCode)) {
        await this.finance.enqueueEventInternal({
          tenantId,
          userId,
          db: tx,
          dto: {
            eventType: 'CLAIM_RESERVE_CHANGED',
            sourceModule: 'CLAIM',
            sourceId: `${id}:v${nextReserveVersion}`,
            currencyCode: claim.currencyCode,
            amount: adj.adjustment,
            adjustment: adj.adjustment,
            idempotencyKey: `CLAIM_RESERVE_CHANGED:CLAIM:${id}:v${nextReserveVersion}`,
            metadata: {
              claimId: id,
              policyId: claim.policyId,
              product: claim.productCode,
              lob: claim.lobCode,
              oldAmount: reserve.currentAmount,
              newAmount: dto.amount,
              aggregateType: 'CLAIM',
              aggregateId: id,
            },
          },
        });
      }

      return claimUpdate;
    });

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'CLAIM_RESERVE',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { amount: dto.amount, version: updated.versionNumber },
    });

    return this.getClaim(id);
  }

  async listReserves(id: string) {
    const detail = await this.getClaim(id);
    return { reserve: detail.reserve, history: detail.reserveHistory };
  }

  async assign(id: string, dto: AssignDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, id);
    await this.db.insert(claimAssignments).values({
      tenantId,
      claimId: id,
      assigneeUserId: dto.assigneeUserId,
      assigneeRole: dto.assigneeRole ?? 'INTERNAL_HANDLER',
      status: 'ACTIVE',
      assignedBy: userId,
    });
    await this.db
      .update(claims)
      .set({ assignedHandlerId: dto.assigneeUserId, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId)));
    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: 'ASSIGNED',
      messageKey: 'claims.event.ASSIGNED',
      actorUserId: userId,
      metadata: { assigneeUserId: dto.assigneeUserId },
    });
    await this.audit.write({
      action: 'ASSIGN',
      resourceType: 'CLAIM',
      resourceId: id,
      result: 'SUCCESS',
    });
    return this.getClaim(id);
  }

  async addNote(id: string, dto: NoteDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, id);
    await this.db.insert(claimNotes).values({
      tenantId,
      claimId: id,
      body: dto.body,
      visibility: dto.visibility ?? 'INTERNAL',
      authorUserId: userId,
    });
    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: 'NOTE_ADDED',
      messageKey: 'claims.event.NOTE_ADDED',
      actorUserId: userId,
    });
    return this.getClaim(id);
  }

  async uploadDocument(id: string, dto: DocumentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireClaim(tenantId, id);
    const storageKey = `${tenantId}/claims/${id}/${Date.now()}-${dto.fileName}`;
    const stored = await this.storage.save({
      tenantId,
      storageKey,
      fileName: dto.fileName,
      contentType: dto.contentType ?? 'text/plain',
      body: Buffer.from(dto.body, 'utf8'),
    });
    await this.db.insert(claimDocuments).values({
      tenantId,
      claimId: id,
      documentType: dto.documentType,
      fileName: dto.fileName,
      contentType: dto.contentType ?? 'text/plain',
      storageKey: stored.storageKey,
      checksum: stored.checksum,
      bytes: stored.bytes.length,
      uploadedBy: userId,
    });
    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: 'DOCUMENT_ADDED',
      messageKey: 'claims.event.DOCUMENT_ADDED',
      actorUserId: userId,
      metadata: { documentType: dto.documentType, fileName: dto.fileName },
    });
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'CLAIM_DOCUMENT',
      resourceId: id,
      result: 'SUCCESS',
    });
    return this.getClaim(id);
  }

  async timeline(id: string) {
    const detail = await this.getClaim(id);
    return { items: detail.timeline };
  }

  async approve(id: string, dto: DecideDto) {
    return this.decide(id, 'APPROVED', dto);
  }

  async reject(id: string, dto: DecideDto) {
    return this.decide(id, 'REJECTED', dto);
  }

  async refer(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, id);
    assertClaimStatusTransition(claim.status as ClaimStatus, 'REFERRED');
    await this.db
      .update(claims)
      .set({ status: 'REFERRED', versionNumber: claim.versionNumber + 1, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId)));
    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: 'REFERRED',
      messageKey: 'claims.event.REFERRED',
      actorUserId: userId,
    });
    await this.audit.write({ action: 'REFER', resourceType: 'CLAIM', resourceId: id, result: 'SUCCESS' });
    return this.getClaim(id);
  }

  // ─── helpers ──────────────────────────────────────────────────────────────

  private async decide(id: string, decision: 'APPROVED' | 'REJECTED', dto: DecideDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const claim = await this.requireClaim(tenantId, id);
    if (dto.expectedVersion != null) {
      try {
        assertOptimisticClaimVersion({
          expectedVersion: dto.expectedVersion,
          currentVersion: claim.versionNumber,
        });
      } catch {
        throw new AppError('CLAIM_VERSION_CHANGED', 'Claim version changed', 409);
      }
    }
    assertClaimStatusTransition(claim.status as ClaimStatus, decision);
    await this.db
      .update(claims)
      .set({
        status: decision,
        versionNumber: claim.versionNumber + 1,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId), eq(claims.versionNumber, claim.versionNumber)));
    await this.db.insert(claimApprovals).values({
      tenantId,
      claimId: id,
      status: decision,
      decidedBy: userId,
      decidedAt: new Date(),
      notes: dto.notes ?? null,
    });
    await this.db.insert(claimEvents).values({
      tenantId,
      claimId: id,
      eventType: decision === 'APPROVED' ? 'APPROVED' : 'REJECTED',
      messageKey: decision === 'APPROVED' ? 'claims.event.APPROVED' : 'claims.event.REJECTED',
      actorUserId: userId,
    });
    await this.audit.write({
      action: decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
      resourceType: 'CLAIM',
      resourceId: id,
      result: 'SUCCESS',
    });
    return this.getClaim(id);
  }

  private async requireClaim(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(claims)
      .where(and(eq(claims.id, id), eq(claims.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Claim not found', 404);
    return row;
  }

  private async allocateClaimNumber(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    tenantId: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    let [seq] = await tx
      .select()
      .from(claimNumberSequences)
      .where(eq(claimNumberSequences.tenantId, tenantId))
      .for('update')
      .limit(1);
    if (!seq) {
      [seq] = await tx
        .insert(claimNumberSequences)
        .values({
          tenantId,
          prefix: 'CLM',
          includeYear: true,
          padding: 6,
          lastSequence: 0,
          yearKey: year,
        })
        .returning();
      if (seq) {
        [seq] = await tx
          .select()
          .from(claimNumberSequences)
          .where(eq(claimNumberSequences.id, seq.id))
          .for('update')
          .limit(1);
      }
    }
    if (!seq) throw new AppError('INTERNAL', 'Failed to allocate claim number', 500);

    let next = seq.lastSequence + 1;
    let yearKey = seq.yearKey;
    if (seq.includeYear && seq.yearKey !== year) {
      next = 1;
      yearKey = year;
    }
    await tx
      .update(claimNumberSequences)
      .set({ lastSequence: next, yearKey, updatedAt: new Date() })
      .where(and(eq(claimNumberSequences.id, seq.id), eq(claimNumberSequences.tenantId, tenantId)));

    return formatClaimNumber(
      {
        prefix: seq.prefix,
        includeYear: seq.includeYear,
        padding: seq.padding,
        lastSequence: next,
        channelCode: seq.channelCode,
      },
      next,
      year,
    );
  }

  private async appendEvent(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    args: {
      tenantId: string;
      claimId: string;
      eventType: (typeof claimEvents.$inferInsert)['eventType'];
      messageKey?: string;
      message?: string;
      actorUserId?: string | null;
      metadata?: Record<string, unknown>;
    },
  ) {
    await tx.insert(claimEvents).values({
      tenantId: args.tenantId,
      claimId: args.claimId,
      eventType: args.eventType,
      messageKey: args.messageKey ?? null,
      message: args.message ?? null,
      actorUserId: args.actorUserId ?? null,
      metadata: args.metadata ?? {},
    });
  }
}
