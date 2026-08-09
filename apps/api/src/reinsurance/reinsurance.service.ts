import { Inject, Injectable } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  checksumPayload,
  isMutableConfigStatus,
  type ConfigStatus,
} from '@insuranex/config-engine';
import {
  allocatePolicyRisks,
  buildAllocationKey,
  buildReinsuranceExecutionKey,
  resolveSumInsuredFromFields,
  selectHistoricalTreatyVersion,
  validateParticipantShares,
  type AllocationResult,
  type ReinsuranceParticipantInput,
  type TreatyVersionConfig,
} from '@insuranex/reinsurance-engine';
import {
  currencyScale,
  moneyAdd,
  moneyFromDecimal,
  moneyIsZero,
  moneyToDecimalString,
  moneyZero,
} from '@insuranex/rating-engine';
import {
  policies,
  policyCovers,
  policyRisks,
  policyVersions,
  reinsuranceAllocationComponents,
  reinsuranceAllocations,
  reinsuranceBrokers,
  reinsuranceParticipants,
  reinsurancePrograms,
  reinsuranceTransactions,
  reinsuranceTreaties,
  reinsuranceTreatyVersions,
  reinsurers,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { FinanceService } from '../finance/finance.service';
import type {
  CreateBrokerDto,
  CreateProgramDto,
  CreateReinsurerDto,
  CreateTreatyDto,
  UpdateTreatyVersionDto,
} from './reinsurance.dto';

@Injectable()
export class ReinsuranceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
  ) {}

  // ─── masters ──────────────────────────────────────────────────────────────

  async listPrograms() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(reinsurancePrograms)
      .where(eq(reinsurancePrograms.tenantId, tenantId))
      .orderBy(asc(reinsurancePrograms.priority), asc(reinsurancePrograms.code));
    return { items };
  }

  async createProgram(dto: CreateProgramDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(reinsurancePrograms)
      .values({
        tenantId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        underwritingYear: dto.underwritingYear,
        currencyCode: dto.currencyCode,
        priority: dto.priority ?? 100,
        effectiveFrom: new Date(dto.effectiveFrom),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) throw new AppError('INTERNAL', 'Failed to create program', 500);
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'REINSURANCE_PROGRAM',
      resourceId: row.id,
      result: 'SUCCESS',
    });
    return row;
  }

  async listReinsurers() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(reinsurers)
      .where(eq(reinsurers.tenantId, tenantId))
      .orderBy(asc(reinsurers.code));
    return { items };
  }

  async createReinsurer(dto: CreateReinsurerDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(reinsurers)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        legalName: dto.legalName ?? null,
        countryCode: dto.countryCode ?? null,
        contactMetadata: dto.contactMetadata ?? {},
      })
      .returning();
    if (!row) throw new AppError('INTERNAL', 'Failed to create reinsurer', 500);
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'REINSURER',
      resourceId: row.id,
      result: 'SUCCESS',
    });
    return row;
  }

  async listBrokers() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(reinsuranceBrokers)
      .where(eq(reinsuranceBrokers.tenantId, tenantId))
      .orderBy(asc(reinsuranceBrokers.code));
    return { items };
  }

  async createBroker(dto: CreateBrokerDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(reinsuranceBrokers)
      .values({ tenantId, code: dto.code, name: dto.name })
      .returning();
    if (!row) throw new AppError('INTERNAL', 'Failed to create broker', 500);
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'REINSURANCE_BROKER',
      resourceId: row.id,
      result: 'SUCCESS',
    });
    return row;
  }

  // ─── treaties ─────────────────────────────────────────────────────────────

  async listTreaties() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(reinsuranceTreaties)
      .where(eq(reinsuranceTreaties.tenantId, tenantId))
      .orderBy(asc(reinsuranceTreaties.priority), asc(reinsuranceTreaties.code));
    return { items };
  }

  async getTreaty(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [treaty] = await this.db
      .select()
      .from(reinsuranceTreaties)
      .where(and(eq(reinsuranceTreaties.id, id), eq(reinsuranceTreaties.tenantId, tenantId)))
      .limit(1);
    if (!treaty) throw new AppError('NOT_FOUND', 'Treaty not found', 404);
    const versions = await this.db
      .select()
      .from(reinsuranceTreatyVersions)
      .where(eq(reinsuranceTreatyVersions.treatyId, id))
      .orderBy(desc(reinsuranceTreatyVersions.versionNumber));
    const latest = versions[0];
    const participants = latest
      ? await this.db
          .select()
          .from(reinsuranceParticipants)
          .where(eq(reinsuranceParticipants.treatyVersionId, latest.id))
          .orderBy(asc(reinsuranceParticipants.displayOrder))
      : [];
    return { treaty, versions, participants };
  }

  async createTreaty(dto: CreateTreatyDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [program] = await this.db
      .select()
      .from(reinsurancePrograms)
      .where(and(eq(reinsurancePrograms.id, dto.programId), eq(reinsurancePrograms.tenantId, tenantId)))
      .limit(1);
    if (!program) throw new AppError('NOT_FOUND', 'Program not found', 404);

    const participants = this.normalizeParticipants(dto.participants ?? [], dto);
    if (participants.length) {
      const check = validateParticipantShares(participants);
      if (!check.valid) {
        throw new AppError('VALIDATION_FAILED', 'Participant shares invalid', 400, { issues: check.issues });
      }
    }

    const created = await this.db.transaction(async (tx) => {
      const [treaty] = await tx
        .insert(reinsuranceTreaties)
        .values({
          tenantId,
          programId: dto.programId,
          code: dto.code,
          nameKey: dto.nameKey,
          descriptionKey: dto.descriptionKey ?? '',
          treatyType: dto.treatyType,
          currencyCode: dto.currencyCode,
          priority: dto.priority ?? 100,
          currentVersionNumber: 1,
          applicableLobs: dto.applicableLobs ?? [],
          applicableProducts: dto.applicableProducts ?? [],
          applicableCovers: dto.applicableCovers ?? [],
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      if (!treaty) throw new AppError('INTERNAL', 'Failed to create treaty', 500);

      const payload = {
        minSumInsured: dto.minSumInsured ?? null,
        participants,
      };
      const [version] = await tx
        .insert(reinsuranceTreatyVersions)
        .values({
          tenantId,
          treatyId: treaty.id,
          versionNumber: 1,
          status: 'DRAFT',
          effectiveFrom: new Date(dto.effectiveFrom),
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          companyRetentionRate: dto.companyRetentionRate ?? null,
          cededRate: dto.cededRate ?? null,
          retentionAmount: dto.retentionAmount ?? null,
          capacityLines: dto.capacityLines ?? null,
          layerLimit: dto.layerLimit ?? null,
          attachmentPoint: dto.attachmentPoint ?? null,
          payload,
          checksum: checksumPayload(payload),
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      if (!version) throw new AppError('INTERNAL', 'Failed to create treaty version', 500);

      if (participants.length) {
        await tx.insert(reinsuranceParticipants).values(
          participants.map((p, i) => ({
            tenantId,
            treatyVersionId: version.id,
            role: p.role,
            reinsurerId: p.reinsurerId ?? null,
            brokerId: p.brokerId ?? null,
            shareRate: p.shareRate,
            displayOrder: i,
            metadata: { code: p.code },
          })),
        );
      }
      return { treaty, version };
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'REINSURANCE_TREATY',
      resourceId: created.treaty.id,
      result: 'SUCCESS',
    });
    return this.getTreaty(created.treaty.id);
  }

  async updateTreatyVersion(treatyId: string, versionId: string, dto: UpdateTreatyVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const detail = await this.getTreaty(treatyId);
    const version = detail.versions.find((v) => v.id === versionId);
    if (!version) throw new AppError('NOT_FOUND', 'Treaty version not found', 404);
    if (!isMutableConfigStatus(version.status as ConfigStatus)) {
      throw new AppError('CONFLICT', 'Treaty version is immutable', 409);
    }

    const participants = dto.participants
      ? this.normalizeParticipants(dto.participants, {
          companyRetentionRate: dto.companyRetentionRate ?? version.companyRetentionRate,
          cededRate: dto.cededRate ?? version.cededRate,
          treatyType: detail.treaty.treatyType,
        })
      : undefined;
    if (participants) {
      const check = validateParticipantShares(participants);
      if (!check.valid) {
        throw new AppError('VALIDATION_FAILED', 'Participant shares invalid', 400, { issues: check.issues });
      }
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(reinsuranceTreatyVersions)
        .set({
          companyRetentionRate:
            dto.companyRetentionRate === undefined ? version.companyRetentionRate : dto.companyRetentionRate,
          cededRate: dto.cededRate === undefined ? version.cededRate : dto.cededRate,
          retentionAmount: dto.retentionAmount === undefined ? version.retentionAmount : dto.retentionAmount,
          capacityLines: dto.capacityLines === undefined ? version.capacityLines : dto.capacityLines,
          layerLimit: dto.layerLimit === undefined ? version.layerLimit : dto.layerLimit,
          attachmentPoint: dto.attachmentPoint === undefined ? version.attachmentPoint : dto.attachmentPoint,
          effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : version.effectiveFrom,
          effectiveTo:
            dto.effectiveTo === undefined
              ? version.effectiveTo
              : dto.effectiveTo
                ? new Date(dto.effectiveTo)
                : null,
          payload: dto.payload ?? version.payload,
          updatedBy: userId,
          updatedAt: new Date(),
          status: 'DRAFT',
        })
        .where(
          and(eq(reinsuranceTreatyVersions.id, versionId), eq(reinsuranceTreatyVersions.tenantId, tenantId)),
        );

      if (participants) {
        await tx
          .delete(reinsuranceParticipants)
          .where(
            and(
              eq(reinsuranceParticipants.treatyVersionId, versionId),
              eq(reinsuranceParticipants.tenantId, tenantId),
            ),
          );
        if (participants.length) {
          await tx.insert(reinsuranceParticipants).values(
            participants.map((p, i) => ({
              tenantId,
              treatyVersionId: versionId,
              role: p.role,
              reinsurerId: p.reinsurerId ?? null,
              brokerId: p.brokerId ?? null,
              shareRate: p.shareRate,
              displayOrder: i,
              metadata: { code: p.code },
            })),
          );
        }
      }
    });

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'REINSURANCE_TREATY',
      resourceId: treatyId,
      result: 'SUCCESS',
      metadata: { versionId },
    });
    return this.getTreaty(treatyId);
  }

  async transitionTreatyVersion(treatyId: string, versionId: string, to: ConfigStatus) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const detail = await this.getTreaty(treatyId);
    const version = detail.versions.find((v) => v.id === versionId);
    if (!version) throw new AppError('NOT_FOUND', 'Treaty version not found', 404);
    assertConfigStatusTransition(version.status as ConfigStatus, to);

    await this.db.transaction(async (tx) => {
      if (to === 'PUBLISHED') {
        await tx
          .update(reinsuranceTreatyVersions)
          .set({ status: 'SUPERSEDED', updatedAt: new Date() })
          .where(
            and(
              eq(reinsuranceTreatyVersions.treatyId, treatyId),
              eq(reinsuranceTreatyVersions.status, 'PUBLISHED'),
              eq(reinsuranceTreatyVersions.tenantId, tenantId),
            ),
          );
      }
      await tx
        .update(reinsuranceTreatyVersions)
        .set({
          status: to,
          publishedAt: to === 'PUBLISHED' ? new Date() : version.publishedAt,
          publishedBy: to === 'PUBLISHED' ? userId : version.publishedBy,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(reinsuranceTreatyVersions.id, versionId), eq(reinsuranceTreatyVersions.tenantId, tenantId)));
    });

    await this.audit.write({
      action: to === 'PUBLISHED' ? 'PUBLISH' : to,
      resourceType: 'REINSURANCE_TREATY',
      resourceId: treatyId,
      result: 'SUCCESS',
      metadata: { versionId, to },
    });
    return this.getTreaty(treatyId);
  }

  // ─── allocation ───────────────────────────────────────────────────────────

  async listPolicyAllocations(policyId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requirePolicy(policyId);
    const items = await this.db
      .select()
      .from(reinsuranceAllocations)
      .where(and(eq(reinsuranceAllocations.policyId, policyId), eq(reinsuranceAllocations.tenantId, tenantId)))
      .orderBy(desc(reinsuranceAllocations.createdAt));
    return { items };
  }

  async getAllocation(policyId: string, allocationId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requirePolicy(policyId);
    const [allocation] = await this.db
      .select()
      .from(reinsuranceAllocations)
      .where(
        and(
          eq(reinsuranceAllocations.id, allocationId),
          eq(reinsuranceAllocations.policyId, policyId),
          eq(reinsuranceAllocations.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!allocation) throw new AppError('NOT_FOUND', 'Allocation not found', 404);
    const components = await this.db
      .select()
      .from(reinsuranceAllocationComponents)
      .where(eq(reinsuranceAllocationComponents.allocationId, allocation.id))
      .orderBy(asc(reinsuranceAllocationComponents.displayOrder));
    return { allocation, components };
  }

  async calculateForPolicy(policyId: string, opts?: { persist?: boolean; policyVersionId?: string }) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const persist = opts?.persist !== false;
    const policy = await this.requirePolicy(policyId);
    const versionId = opts?.policyVersionId ?? (await this.currentVersionId(policyId, policy.currentVersionNumber));
    const [version] = await this.db
      .select()
      .from(policyVersions)
      .where(and(eq(policyVersions.id, versionId), eq(policyVersions.tenantId, tenantId)))
      .limit(1);
    if (!version) throw new AppError('NOT_FOUND', 'Policy version not found', 404);

    const risks = await this.db
      .select()
      .from(policyRisks)
      .where(eq(policyRisks.policyVersionId, versionId))
      .orderBy(asc(policyRisks.sequence));
    const covers = await this.db
      .select()
      .from(policyCovers)
      .where(and(eq(policyCovers.policyVersionId, versionId), eq(policyCovers.selected, true)));

    const treaties = await this.loadPublishedTreatyConfigs(tenantId, version.effectiveFrom);
    const snap = policy.snapshot as {
      product?: { code?: string };
      quoteConfigSnapshot?: { productSnapshot?: { product?: { lobCode?: string } } };
    };
    const productCode = snap.product?.code;
    const lobCode = snap.quoteConfigSnapshot?.productSnapshot?.product?.lobCode;
    const coverCodes = covers.map((c) => c.coverCode);
    const riskInputs = risks.map((r, idx) => ({
      riskId: r.id,
      riskReference: r.riskReference,
      fieldValues: (r.fieldValues ?? {}) as Record<string, unknown>,
      coverCodes,
      sumInsured: resolveSumInsuredFromFields((r.fieldValues ?? {}) as Record<string, unknown>),
      // Foundation: attribute full gross premium to primary risk; multi-risk premium split deferred.
      premium: idx === 0 ? String(policy.totalPremium) : '0',
      lobCode,
      productCode,
    }));

    const { allocations, conflicts } = allocatePolicyRisks({
      treaties,
      risks: riskInputs,
      currencyCode: policy.currencyCode,
      asOf: version.effectiveFrom,
    });

    if (conflicts.length) {
      throw new AppError('CONFIGURATION_CONFLICT', conflicts.join('; '), 409, { conflicts });
    }

    if (!persist) {
      return { preview: true, allocations, conflicts: [] };
    }

    const configFingerprint = treaties
      .map((t) => `${t.treatyId}@${t.versionNumber}`)
      .sort()
      .join('|');
    const executionKey = buildReinsuranceExecutionKey({
      policyId,
      policyVersionId: versionId,
      configFingerprint: configFingerprint || 'NONE',
    });

    const existingTx = await this.db
      .select()
      .from(reinsuranceTransactions)
      .where(
        and(eq(reinsuranceTransactions.tenantId, tenantId), eq(reinsuranceTransactions.executionKey, executionKey)),
      )
      .limit(1);
    if (existingTx[0]) {
      return this.listPolicyAllocations(policyId);
    }

    try {
      await this.db.transaction(async (tx) => {
        const [txn] = await tx
          .insert(reinsuranceTransactions)
          .values({
            tenantId,
            policyId,
            policyVersionId: versionId,
            transactionType: 'ALLOCATION',
            executionKey,
            status: 'EXECUTED',
            currencyCode: policy.currencyCode,
            createdBy: userId,
            metadata: { configFingerprint },
          })
          .returning();
        if (!txn) throw new AppError('INTERNAL', 'Failed to create reinsurance transaction', 500);

        for (const alloc of allocations) {
          await this.persistAllocation(tx, {
            tenantId,
            transactionId: txn.id,
            policyId,
            policyVersionId: versionId,
            alloc,
          });
        }

        const scale = currencyScale(policy.currencyCode);
        let totalCededMoney = moneyZero(policy.currencyCode, scale);
        for (const a of allocations) {
          totalCededMoney = moneyAdd(
            totalCededMoney,
            moneyFromDecimal(a.cededPremium || '0', policy.currencyCode, scale),
          );
        }
        if (!moneyIsZero(totalCededMoney)) {
          await this.finance.enqueueEventInternal({
            tenantId,
            userId,
            db: tx,
            dto: {
              eventType: 'REINSURANCE_PREMIUM_CEDED',
              sourceModule: 'REINSURANCE',
              sourceId: executionKey,
              currencyCode: policy.currencyCode,
              amount: moneyToDecimalString(totalCededMoney),
              idempotencyKey: `REINSURANCE_PREMIUM_CEDED:REINSURANCE:${executionKey}`,
              metadata: {
                policyId,
                policyVersionId: versionId,
                allocationCount: allocations.length,
                product: productCode ?? null,
                lob: lobCode ?? null,
                aggregateType: 'REINSURANCE',
                aggregateId: executionKey,
              },
            },
          });
        }
      });
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        return this.listPolicyAllocations(policyId);
      }
      throw err;
    }

    await this.audit.write({
      action: 'ALLOCATE',
      resourceType: 'REINSURANCE_ALLOCATION',
      resourceId: policyId,
      result: 'SUCCESS',
      metadata: { policyVersionId: versionId, count: allocations.length },
    });

    return this.listPolicyAllocations(policyId);
  }

  /** Hook for Phase 8 endorsement execute / Phase 7 issuance. */
  async allocateAfterPolicyVersionChange(policyId: string, policyVersionId: string) {
    return this.calculateForPolicy(policyId, { persist: true, policyVersionId });
  }

  // ─── helpers ──────────────────────────────────────────────────────────────

  private normalizeParticipants(
    raw: Array<{
      role: 'COMPANY' | 'REINSURER' | 'BROKER';
      shareRate: string;
      reinsurerId?: string | null;
      brokerId?: string | null;
      code?: string;
    }>,
    ctx: {
      companyRetentionRate?: string | null;
      cededRate?: string | null;
      treatyType?: string;
    },
  ): ReinsuranceParticipantInput[] {
    if (raw.length) {
      return raw.map((p, i) => ({
        role: p.role,
        shareRate: p.shareRate,
        reinsurerId: p.reinsurerId ?? null,
        brokerId: p.brokerId ?? null,
        code: p.code ?? `${p.role}_${i + 1}`,
      }));
    }
    if (ctx.companyRetentionRate && ctx.cededRate) {
      return [
        { role: 'COMPANY', code: 'COMPANY', shareRate: ctx.companyRetentionRate },
        { role: 'REINSURER', code: 'TREATY_POOL', shareRate: ctx.cededRate },
      ];
    }
    return [];
  }

  private async requirePolicy(policyId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [policy] = await this.db
      .select()
      .from(policies)
      .where(and(eq(policies.id, policyId), eq(policies.tenantId, tenantId)))
      .limit(1);
    if (!policy) throw new AppError('NOT_FOUND', 'Policy not found', 404);
    return policy;
  }

  private async currentVersionId(policyId: string, versionNumber: number) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select()
      .from(policyVersions)
      .where(
        and(
          eq(policyVersions.policyId, policyId),
          eq(policyVersions.versionNumber, versionNumber),
          eq(policyVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Current policy version not found', 404);
    return row.id;
  }

  private async loadPublishedTreatyConfigs(tenantId: string, asOf: Date): Promise<TreatyVersionConfig[]> {
    const treatyRows = await this.db
      .select()
      .from(reinsuranceTreaties)
      .where(and(eq(reinsuranceTreaties.tenantId, tenantId), eq(reinsuranceTreaties.status, 'ACTIVE')));

    const configs: TreatyVersionConfig[] = [];
    for (const treaty of treatyRows) {
      const versions = await this.db
        .select()
        .from(reinsuranceTreatyVersions)
        .where(eq(reinsuranceTreatyVersions.treatyId, treaty.id));
      const selected = selectHistoricalTreatyVersion(versions, asOf);
      if (!selected) continue;
      const participants = await this.db
        .select()
        .from(reinsuranceParticipants)
        .where(eq(reinsuranceParticipants.treatyVersionId, selected.id))
        .orderBy(asc(reinsuranceParticipants.displayOrder));

      const payload = (selected.payload ?? {}) as { minSumInsured?: string | null };
      configs.push({
        id: selected.id,
        treatyId: treaty.id,
        treatyCode: treaty.code,
        treatyType: treaty.treatyType,
        versionNumber: selected.versionNumber,
        priority: treaty.priority,
        effectiveFrom: selected.effectiveFrom,
        effectiveTo: selected.effectiveTo,
        currencyCode: treaty.currencyCode,
        companyRetentionRate: selected.companyRetentionRate,
        cededRate: selected.cededRate,
        retentionAmount: selected.retentionAmount,
        capacityLines: selected.capacityLines,
        layerLimit: selected.layerLimit,
        attachmentPoint: selected.attachmentPoint,
        applicableLobs: (treaty.applicableLobs ?? []) as string[],
        applicableProducts: (treaty.applicableProducts ?? []) as string[],
        applicableCovers: (treaty.applicableCovers ?? []) as string[],
        participants: participants.map((p, i) => ({
          role: p.role,
          code: String((p.metadata as { code?: string })?.code ?? `${p.role}_${i + 1}`),
          shareRate: String(p.shareRate),
          reinsurerId: p.reinsurerId,
          brokerId: p.brokerId,
        })),
        minSumInsured: payload.minSumInsured ?? null,
      });
    }
    return configs;
  }

  private async persistAllocation(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    args: {
      tenantId: string;
      transactionId: string;
      policyId: string;
      policyVersionId: string;
      alloc: AllocationResult;
    },
  ) {
    const allocationKey = buildAllocationKey({
      policyVersionId: args.policyVersionId,
      riskId: args.alloc.riskId,
      treatyVersionId: args.alloc.treatyVersionId,
    });
    const [row] = await tx
      .insert(reinsuranceAllocations)
      .values({
        tenantId: args.tenantId,
        transactionId: args.transactionId,
        policyId: args.policyId,
        policyVersionId: args.policyVersionId,
        policyRiskId: args.alloc.riskId,
        treatyId: args.alloc.treatyId,
        treatyVersionId: args.alloc.treatyVersionId,
        status: 'ACTIVE',
        allocationKey,
        currencyCode: args.alloc.currencyCode,
        grossSumInsured: args.alloc.grossSumInsured,
        grossPremium: args.alloc.grossPremium,
        retentionSumInsured: args.alloc.retentionSumInsured,
        retentionPremium: args.alloc.retentionPremium,
        cededSumInsured: args.alloc.cededSumInsured,
        cededPremium: args.alloc.cededPremium,
        cededRate: args.alloc.cededRate,
        retentionRate: args.alloc.retentionRate,
        snapshot: args.alloc.snapshot,
        calculationTrace: args.alloc.calculationTrace,
      })
      .returning();
    if (!row) throw new AppError('INTERNAL', 'Failed to persist allocation', 500);

    if (args.alloc.components.length) {
      await tx.insert(reinsuranceAllocationComponents).values(
        args.alloc.components.map((c) => ({
          tenantId: args.tenantId,
          allocationId: row.id,
          role: c.role,
          reinsurerId: c.reinsurerId ?? null,
          brokerId: c.brokerId ?? null,
          participantCode: c.participantCode,
          shareRate: c.shareRate,
          sumInsured: c.sumInsured,
          premium: c.premium,
          displayOrder: c.displayOrder,
        })),
      );
    }
  }
}
