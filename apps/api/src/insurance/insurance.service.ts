import { Inject, Injectable } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  buildProductSnapshotChecksum,
  checksumPayload,
  isMutableConfigStatus,
  isPublishedLocked,
  prepareTemplateClone,
  resolveFieldBehavior,
  type ConfigStatus,
  type CoverAssignmentKind,
  type FieldAssignmentTargetType,
  type ProductSnapshot,
} from '@insuranex/product-engine';
import { MESSAGE_KEYS } from '@insuranex/experience-engine';
import {
  configurationItems,
  configurationVersions,
  insuranceCoverAssignments,
  insuranceCovers,
  insuranceFieldAssignments,
  insuranceLobs,
  insuranceProductRisks,
  insuranceProducts,
  insuranceProductTemplates,
  insuranceRiskTypes,
  insuranceSubClasses,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type {
  CloneTemplateDto,
  CreateCoverAssignmentDto,
  CreateCoverDto,
  CreateFieldAssignmentDto,
  CreateLobDto,
  CreateProductDto,
  CreateProductRiskDto,
  CreateRiskTypeDto,
  CreateSubClassDto,
  CreateTemplateDto,
  UpdateCoverDto,
  UpdateLobDto,
  UpdateProductDto,
  UpdateRiskTypeDto,
} from './insurance.dto';

function notFound(message = 'Resource not found'): never {
  throw new AppError(
    'RESOURCE_NOT_FOUND',
    message,
    404,
    undefined,
    MESSAGE_KEYS.RESOURCE_NOT_FOUND,
  );
}

/** Pure helper: throws when a configuration version is not editable. */
export function ensureDraftMutable(version: { status: string }): void {
  if (!isMutableConfigStatus(version.status as ConfigStatus)) {
    throw new AppError(
      'CONFIGURATION_IMMUTABLE',
      'Version is not editable; create a new draft first',
      409,
      undefined,
      MESSAGE_KEYS.CONFIGURATION_IMMUTABLE,
    );
  }
}

export { resolveFieldBehavior };

@Injectable()
export class InsuranceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  // ─── LOBs ─────────────────────────────────────────────────────────────────

  async listLobs() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(insuranceLobs)
      .where(eq(insuranceLobs.tenantId, tenantId))
      .orderBy(asc(insuranceLobs.displayOrder), asc(insuranceLobs.code));
    return { items };
  }

  async getLob(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    return this.findLob(tenantId, id);
  }

  async createLob(dto: CreateLobDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();

    const existing = await this.db
      .select({ id: insuranceLobs.id })
      .from(insuranceLobs)
      .where(and(eq(insuranceLobs.tenantId, tenantId), eq(insuranceLobs.code, dto.code)))
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'LOB code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const [row] = await this.db
      .insert(insuranceLobs)
      .values({
        tenantId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        displayOrder: dto.displayOrder ?? 0,
        status: dto.status ?? 'ACTIVE',
        iconRef: dto.iconRef,
        metadata: dto.metadata ?? {},
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create LOB', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_LOB',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { code: row.code },
    });

    return row;
  }

  async updateLob(id: string, patch: UpdateLobDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.findLob(tenantId, id);

    const [updated] = await this.db
      .update(insuranceLobs)
      .set({
        ...(patch.nameKey !== undefined ? { nameKey: patch.nameKey } : {}),
        ...(patch.descriptionKey !== undefined ? { descriptionKey: patch.descriptionKey } : {}),
        ...(patch.displayOrder !== undefined ? { displayOrder: patch.displayOrder } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.iconRef !== undefined ? { iconRef: patch.iconRef } : {}),
        ...(patch.metadata !== undefined ? { metadata: patch.metadata } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(insuranceLobs.id, id), eq(insuranceLobs.tenantId, tenantId)))
      .returning();

    if (!updated) notFound('LOB not found');

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'INSURANCE_LOB',
      resourceId: id,
      result: 'SUCCESS',
    });

    return updated;
  }

  // ─── Covers ───────────────────────────────────────────────────────────────

  async listCovers() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(insuranceCovers)
      .where(or(isNull(insuranceCovers.tenantId), eq(insuranceCovers.tenantId, tenantId)))
      .orderBy(asc(insuranceCovers.displayOrder), asc(insuranceCovers.code));
    return { items };
  }

  async getCover(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select()
      .from(insuranceCovers)
      .where(
        and(
          eq(insuranceCovers.id, id),
          or(isNull(insuranceCovers.tenantId), eq(insuranceCovers.tenantId, tenantId)),
        ),
      )
      .limit(1);
    if (!row) notFound('Cover not found');
    return row;
  }

  async createCover(dto: CreateCoverDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();

    const existing = await this.db
      .select({ id: insuranceCovers.id })
      .from(insuranceCovers)
      .where(and(eq(insuranceCovers.tenantId, tenantId), eq(insuranceCovers.code, dto.code)))
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'Cover code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const [row] = await this.db
      .insert(insuranceCovers)
      .values({
        tenantId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        category: dto.category ?? 'GENERAL',
        displayOrder: dto.displayOrder ?? 0,
        status: dto.status ?? 'ACTIVE',
        limitConfig: dto.limitConfig ?? {},
        metadata: dto.metadata ?? {},
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create cover', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_COVER',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { code: row.code },
    });

    return row;
  }

  async updateCover(id: string, patch: UpdateCoverDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select()
      .from(insuranceCovers)
      .where(eq(insuranceCovers.id, id))
      .limit(1);

    // Platform rows and cross-tenant → 404 (tenant-owned only)
    if (!row || row.tenantId === null || row.tenantId !== tenantId) {
      notFound('Cover not found');
    }

    const [updated] = await this.db
      .update(insuranceCovers)
      .set({
        ...(patch.nameKey !== undefined ? { nameKey: patch.nameKey } : {}),
        ...(patch.descriptionKey !== undefined ? { descriptionKey: patch.descriptionKey } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.displayOrder !== undefined ? { displayOrder: patch.displayOrder } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.limitConfig !== undefined ? { limitConfig: patch.limitConfig } : {}),
        ...(patch.metadata !== undefined ? { metadata: patch.metadata } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(insuranceCovers.id, id), eq(insuranceCovers.tenantId, tenantId)))
      .returning();

    if (!updated) notFound('Cover not found');

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'INSURANCE_COVER',
      resourceId: id,
      result: 'SUCCESS',
    });

    return updated;
  }

  // ─── Risk types ───────────────────────────────────────────────────────────

  async listRiskTypes() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(insuranceRiskTypes)
      .where(or(isNull(insuranceRiskTypes.tenantId), eq(insuranceRiskTypes.tenantId, tenantId)))
      .orderBy(asc(insuranceRiskTypes.displayOrder), asc(insuranceRiskTypes.code));
    return { items };
  }

  async getRiskType(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select()
      .from(insuranceRiskTypes)
      .where(
        and(
          eq(insuranceRiskTypes.id, id),
          or(isNull(insuranceRiskTypes.tenantId), eq(insuranceRiskTypes.tenantId, tenantId)),
        ),
      )
      .limit(1);
    if (!row) notFound('Risk type not found');
    return row;
  }

  async createRiskType(dto: CreateRiskTypeDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();

    const existing = await this.db
      .select({ id: insuranceRiskTypes.id })
      .from(insuranceRiskTypes)
      .where(and(eq(insuranceRiskTypes.tenantId, tenantId), eq(insuranceRiskTypes.code, dto.code)))
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'Risk type code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const [row] = await this.db
      .insert(insuranceRiskTypes)
      .values({
        tenantId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        displayOrder: dto.displayOrder ?? 0,
        status: dto.status ?? 'ACTIVE',
        metadata: dto.metadata ?? {},
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create risk type', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_RISK',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { code: row.code },
    });

    return row;
  }

  async updateRiskType(id: string, patch: UpdateRiskTypeDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .select()
      .from(insuranceRiskTypes)
      .where(eq(insuranceRiskTypes.id, id))
      .limit(1);

    if (!row || row.tenantId === null || row.tenantId !== tenantId) {
      notFound('Risk type not found');
    }

    const [updated] = await this.db
      .update(insuranceRiskTypes)
      .set({
        ...(patch.nameKey !== undefined ? { nameKey: patch.nameKey } : {}),
        ...(patch.descriptionKey !== undefined ? { descriptionKey: patch.descriptionKey } : {}),
        ...(patch.displayOrder !== undefined ? { displayOrder: patch.displayOrder } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.metadata !== undefined ? { metadata: patch.metadata } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(insuranceRiskTypes.id, id), eq(insuranceRiskTypes.tenantId, tenantId)))
      .returning();

    if (!updated) notFound('Risk type not found');

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'INSURANCE_RISK',
      resourceId: id,
      result: 'SUCCESS',
    });

    return updated;
  }

  // ─── Products ─────────────────────────────────────────────────────────────

  async listProducts() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(insuranceProducts)
      .where(eq(insuranceProducts.tenantId, tenantId))
      .orderBy(asc(insuranceProducts.displayOrder), asc(insuranceProducts.code));
    return { items };
  }

  async getProduct(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, id);

    const [lob] = await this.db
      .select()
      .from(insuranceLobs)
      .where(and(eq(insuranceLobs.id, product.lobId), eq(insuranceLobs.tenantId, tenantId)))
      .limit(1);

    const subClasses = await this.db
      .select()
      .from(insuranceSubClasses)
      .where(
        and(eq(insuranceSubClasses.productId, id), eq(insuranceSubClasses.tenantId, tenantId)),
      )
      .orderBy(asc(insuranceSubClasses.displayOrder));

    const coverAssignmentRows = await this.db
      .select({
        assignment: insuranceCoverAssignments,
        cover: insuranceCovers,
      })
      .from(insuranceCoverAssignments)
      .innerJoin(insuranceCovers, eq(insuranceCovers.id, insuranceCoverAssignments.coverId))
      .where(
        and(
          eq(insuranceCoverAssignments.productId, id),
          eq(insuranceCoverAssignments.tenantId, tenantId),
        ),
      )
      .orderBy(asc(insuranceCoverAssignments.displayOrder));

    const riskRows = await this.db
      .select({
        risk: insuranceProductRisks,
        riskType: insuranceRiskTypes,
      })
      .from(insuranceProductRisks)
      .innerJoin(insuranceRiskTypes, eq(insuranceRiskTypes.id, insuranceProductRisks.riskTypeId))
      .where(
        and(eq(insuranceProductRisks.productId, id), eq(insuranceProductRisks.tenantId, tenantId)),
      )
      .orderBy(asc(insuranceProductRisks.displayOrder));

    const riskTypeIds = riskRows.map((r) => r.risk.riskTypeId);
    const subClassIds = subClasses.map((s) => s.id);
    const fieldTargetIds = [id, ...riskTypeIds, ...subClassIds];

    const fieldAssignmentRows = await this.db
      .select({
        assignment: insuranceFieldAssignments,
        fieldItem: configurationItems,
      })
      .from(insuranceFieldAssignments)
      .innerJoin(
        configurationItems,
        eq(configurationItems.id, insuranceFieldAssignments.fieldItemId),
      )
      .where(
        and(
          eq(insuranceFieldAssignments.tenantId, tenantId),
          inArray(insuranceFieldAssignments.targetId, fieldTargetIds),
        ),
      )
      .orderBy(asc(insuranceFieldAssignments.displayOrder));

    const fieldAssignments = fieldAssignmentRows
      .filter((row) => {
        if (row.assignment.targetType === 'PRODUCT') return row.assignment.targetId === id;
        if (row.assignment.targetType === 'RISK_TYPE') return riskTypeIds.includes(row.assignment.targetId);
        if (row.assignment.targetType === 'SUB_CLASS') return subClassIds.includes(row.assignment.targetId);
        return false;
      })
      .map((row) => ({
        ...row.assignment,
        fieldCode: row.fieldItem.code,
      }));

    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, product.configurationItemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));

    return {
      ...product,
      lob: lob ?? null,
      subClasses,
      coverAssignments: coverAssignmentRows.map((r) => ({ ...r.assignment, cover: r.cover })),
      risks: riskRows.map((r) => ({ ...r.risk, riskType: r.riskType })),
      fieldAssignments,
      versions,
    };
  }

  async createProduct(dto: CreateProductDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.findLob(tenantId, dto.lobId);

    const existing = await this.db
      .select({ id: insuranceProducts.id })
      .from(insuranceProducts)
      .where(and(eq(insuranceProducts.tenantId, tenantId), eq(insuranceProducts.code, dto.code)))
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'Product code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const emptySnapshot: Record<string, unknown> = {
      schemaVersion: 1,
      product: { code: dto.code },
      subClasses: [],
      covers: [],
      risks: [],
      fieldAssignments: [],
    };

    const created = await this.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(configurationItems)
        .values({
          tenantId,
          scope: 'PRODUCT',
          componentType: 'PRODUCT',
          code: dto.code,
          name: dto.nameKey,
          description: dto.descriptionKey ?? '',
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();

      if (!item) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create product configuration item', 500);
      }

      const [version] = await tx
        .insert(configurationVersions)
        .values({
          tenantId,
          configurationItemId: item.id,
          versionNumber: 1,
          status: 'DRAFT',
          payload: emptySnapshot,
          checksum: checksumPayload(emptySnapshot),
          createdBy: userId,
        })
        .returning();

      if (!version) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create product version', 500);
      }

      const [product] = await tx
        .insert(insuranceProducts)
        .values({
          tenantId,
          lobId: dto.lobId,
          code: dto.code,
          nameKey: dto.nameKey,
          descriptionKey: dto.descriptionKey ?? '',
          supportedCurrencies: dto.supportedCurrencies ?? [],
          supportedLocales: dto.supportedLocales ?? [],
          templateCode: dto.templateCode,
          displayOrder: dto.displayOrder ?? 0,
          configurationItemId: item.id,
          metadata: dto.metadata ?? {},
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();

      if (!product) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create product', 500);
      }

      return { product, item, version };
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: created.product.id,
      result: 'SUCCESS',
      metadata: { code: created.product.code, configurationItemId: created.item.id },
    });

    return created;
  }

  async updateProduct(id: string, patch: UpdateProductDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.findProduct(tenantId, id);

    if (patch.lobId) {
      await this.findLob(tenantId, patch.lobId);
    }

    const [updated] = await this.db
      .update(insuranceProducts)
      .set({
        ...(patch.nameKey !== undefined ? { nameKey: patch.nameKey } : {}),
        ...(patch.descriptionKey !== undefined ? { descriptionKey: patch.descriptionKey } : {}),
        ...(patch.lobId !== undefined ? { lobId: patch.lobId } : {}),
        ...(patch.businessStatus !== undefined ? { businessStatus: patch.businessStatus } : {}),
        ...(patch.supportedCurrencies !== undefined
          ? { supportedCurrencies: patch.supportedCurrencies }
          : {}),
        ...(patch.supportedLocales !== undefined
          ? { supportedLocales: patch.supportedLocales }
          : {}),
        ...(patch.displayOrder !== undefined ? { displayOrder: patch.displayOrder } : {}),
        ...(patch.pricingConfig !== undefined ? { pricingConfig: patch.pricingConfig } : {}),
        ...(patch.metadata !== undefined ? { metadata: patch.metadata } : {}),
        ...(patch.effectiveFrom !== undefined
          ? { effectiveFrom: patch.effectiveFrom ? new Date(patch.effectiveFrom) : null }
          : {}),
        ...(patch.effectiveTo !== undefined
          ? { effectiveTo: patch.effectiveTo ? new Date(patch.effectiveTo) : null }
          : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(insuranceProducts.id, id), eq(insuranceProducts.tenantId, tenantId)))
      .returning();

    if (!updated) notFound('Product not found');

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: id,
      result: 'SUCCESS',
    });

    return updated;
  }

  async createSubClass(productId: string, dto: CreateSubClassDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findProduct(tenantId, productId);

    const [row] = await this.db
      .insert(insuranceSubClasses)
      .values({
        tenantId,
        productId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        displayOrder: dto.displayOrder ?? 0,
        status: dto.status ?? 'ACTIVE',
        metadata: dto.metadata ?? {},
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create sub-class', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { subClassId: row.id, code: row.code },
    });

    return row;
  }

  async createCoverAssignment(productId: string, dto: CreateCoverAssignmentDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findProduct(tenantId, productId);
    await this.getCover(dto.coverId);

    if (dto.subClassId) {
      const [sub] = await this.db
        .select()
        .from(insuranceSubClasses)
        .where(
          and(
            eq(insuranceSubClasses.id, dto.subClassId),
            eq(insuranceSubClasses.productId, productId),
            eq(insuranceSubClasses.tenantId, tenantId),
          ),
        )
        .limit(1);
      if (!sub) notFound('Sub-class not found');
    }

    const kind = dto.assignmentKind ?? 'OPTIONAL';
    const mandatory = dto.mandatory ?? kind === 'MANDATORY';

    const [row] = await this.db
      .insert(insuranceCoverAssignments)
      .values({
        tenantId,
        productId,
        coverId: dto.coverId,
        subClassId: dto.subClassId ?? null,
        assignmentKind: kind,
        mandatory,
        defaultSelected: dto.defaultSelected ?? mandatory,
        displayOrder: dto.displayOrder ?? 0,
        eligibility: dto.eligibility ?? {},
        dependencies: dto.dependencies ?? {},
        exclusions: dto.exclusions ?? {},
        limitOverrides: dto.limitOverrides ?? {},
        metadata: dto.metadata ?? {},
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create cover assignment', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { coverAssignmentId: row.id, coverId: dto.coverId },
    });

    return row;
  }

  async createProductRisk(productId: string, dto: CreateProductRiskDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findProduct(tenantId, productId);
    await this.getRiskType(dto.riskTypeId);

    const [row] = await this.db
      .insert(insuranceProductRisks)
      .values({
        tenantId,
        productId,
        riskTypeId: dto.riskTypeId,
        displayOrder: dto.displayOrder ?? 0,
        isPrimary: dto.isPrimary ?? true,
        config: dto.config ?? {},
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create product risk', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { productRiskId: row.id, riskTypeId: dto.riskTypeId },
    });

    return row;
  }

  async createFieldAssignment(productId: string | undefined, dto: CreateFieldAssignmentDto) {
    const { tenantId } = RequestContext.requirePrincipal();

    if (dto.targetType === 'PRODUCT') {
      await this.findProduct(tenantId, dto.targetId);
    } else if (productId) {
      await this.findProduct(tenantId, productId);
    }

    const [fieldItem] = await this.db
      .select()
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.id, dto.fieldItemId),
          eq(configurationItems.tenantId, tenantId),
          eq(configurationItems.componentType, 'FIELD'),
        ),
      )
      .limit(1);
    if (!fieldItem) notFound('Field not found');

    const [row] = await this.db
      .insert(insuranceFieldAssignments)
      .values({
        tenantId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        fieldItemId: dto.fieldItemId,
        section: dto.section ?? 'main',
        displayOrder: dto.displayOrder ?? 0,
        required: dto.required ?? null,
        readOnly: dto.readOnly ?? null,
        visible: dto.visible ?? null,
        defaultValue: dto.defaultValue ?? null,
        validationOverride: dto.validationOverride ?? {},
        metadata: dto.metadata ?? {},
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create field assignment', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId ?? dto.targetId,
      result: 'SUCCESS',
      metadata: {
        fieldAssignmentId: row.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        fieldItemId: dto.fieldItemId,
      },
    });

    return row;
  }

  async buildSnapshot(productId: string): Promise<ProductSnapshot> {
    const detail = await this.getProduct(productId);
    const lobCode = detail.lob?.code ?? '';

    const subClassCodeById = new Map(detail.subClasses.map((s) => [s.id, s.code]));

    return {
      schemaVersion: 1,
      product: {
        id: detail.id,
        code: detail.code,
        nameKey: detail.nameKey,
        descriptionKey: detail.descriptionKey,
        lobCode,
        businessStatus: detail.businessStatus,
        supportedCurrencies: detail.supportedCurrencies ?? [],
        supportedLocales: detail.supportedLocales ?? [],
        pricingConfig: (detail.pricingConfig ?? {}) as Record<string, unknown>,
        effectiveFrom: detail.effectiveFrom?.toISOString() ?? null,
        effectiveTo: detail.effectiveTo?.toISOString() ?? null,
      },
      subClasses: detail.subClasses.map((s) => ({
        id: s.id,
        code: s.code,
        nameKey: s.nameKey,
        descriptionKey: s.descriptionKey,
        displayOrder: s.displayOrder,
      })),
      covers: detail.coverAssignments.map((a) => ({
        assignmentId: a.id,
        coverCode: a.cover.code,
        coverId: a.coverId,
        subClassCode: a.subClassId ? (subClassCodeById.get(a.subClassId) ?? null) : null,
        assignmentKind: a.assignmentKind as CoverAssignmentKind,
        mandatory: a.mandatory,
        defaultSelected: a.defaultSelected,
        displayOrder: a.displayOrder,
        limitOverrides: (a.limitOverrides ?? {}) as Record<string, unknown>,
      })),
      risks: detail.risks.map((r) => ({
        riskTypeCode: r.riskType.code,
        riskTypeId: r.riskTypeId,
        isPrimary: r.isPrimary,
        displayOrder: r.displayOrder,
        config: (r.config ?? {}) as Record<string, unknown>,
      })),
      fieldAssignments: detail.fieldAssignments.map((f) => ({
        targetType: f.targetType as FieldAssignmentTargetType,
        targetId: f.targetId,
        fieldItemId: f.fieldItemId,
        fieldCode: (f as { fieldCode?: string }).fieldCode,
        section: f.section,
        displayOrder: f.displayOrder,
        required: f.required,
        readOnly: f.readOnly,
        visible: f.visible,
        defaultValue: f.defaultValue,
        validationOverride: (f.validationOverride ?? {}) as Record<string, unknown>,
        metadata: (f.metadata ?? {}) as Record<string, unknown>,
      })),
    };
  }

  async listVersions(productId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, productId);
    const items = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, product.configurationItemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));
    return { items };
  }

  async createVersion(productId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, productId);

    const [latest] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, product.configurationItemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber))
      .limit(1);

    if (!latest) notFound('Product version not found');

    const openDraft = await this.db
      .select({ id: configurationVersions.id })
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, product.configurationItemId),
          eq(configurationVersions.status, 'DRAFT'),
        ),
      )
      .limit(1);
    if (openDraft[0]) {
      throw new AppError('CONFLICT', 'A DRAFT version already exists; edit it instead', 409);
    }

    const snapshot = await this.buildSnapshot(productId);
    const payload = snapshot as unknown as Record<string, unknown>;

    const [created] = await this.db
      .insert(configurationVersions)
      .values({
        tenantId,
        configurationItemId: product.configurationItemId,
        versionNumber: latest.versionNumber + 1,
        status: 'DRAFT',
        payload,
        checksum: checksumPayload(payload),
        supersedesVersionId: latest.status === 'PUBLISHED' ? latest.id : latest.supersedesVersionId,
        createdBy: userId,
      })
      .returning();

    await this.audit.write({
      action: 'VERSION_CREATE',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { versionId: created?.id, versionNumber: created?.versionNumber },
    });

    return created;
  }

  async transitionVersion(productId: string, versionId: string, toStatus: ConfigStatus) {
    if (toStatus === 'PUBLISHED') {
      return this.publishProduct(productId, versionId);
    }

    const { tenantId, userId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, productId);
    const version = await this.findVersion(tenantId, product.configurationItemId, versionId);

    if (isPublishedLocked(version.status as ConfigStatus) && toStatus !== 'SUPERSEDED' && toStatus !== 'RETIRED') {
      throw new AppError(
        'CONFIGURATION_IMMUTABLE',
        'Published configuration is immutable',
        409,
        undefined,
        MESSAGE_KEYS.CONFIGURATION_IMMUTABLE,
      );
    }

    assertConfigStatusTransition(version.status as ConfigStatus, toStatus);

    const patch: Partial<typeof configurationVersions.$inferInsert> = {
      status: toStatus,
      updatedAt: new Date(),
    };
    if (toStatus === 'APPROVED') {
      patch.approvedBy = userId;
      patch.approvedAt = new Date();
    }
    if (toStatus === 'VALIDATED') {
      patch.validatedBy = userId;
      patch.validatedAt = new Date();
    }

    const [updated] = await this.db
      .update(configurationVersions)
      .set(patch)
      .where(
        and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)),
      )
      .returning();

    const action =
      toStatus === 'VALIDATED'
        ? 'VALIDATE'
        : toStatus === 'UAT'
          ? 'SUBMIT'
          : toStatus === 'APPROVED'
            ? 'APPROVE'
            : toStatus === 'RETIRED'
              ? 'RETIRE'
              : 'UPDATE';

    await this.audit.write({
      action,
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { from: version.status, to: toStatus, versionId },
    });

    return updated;
  }

  async publishProduct(productId: string, versionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const product = await this.findProduct(tenantId, productId);
    const version = await this.findVersion(tenantId, product.configurationItemId, versionId);

    if (isPublishedLocked(version.status as ConfigStatus) && version.status === 'PUBLISHED') {
      throw new AppError(
        'CONFIGURATION_IMMUTABLE',
        'Published configuration cannot be overwritten',
        409,
        undefined,
        MESSAGE_KEYS.CONFIGURATION_IMMUTABLE,
      );
    }

    assertConfigStatusTransition(version.status as ConfigStatus, 'PUBLISHED');

    const snapshot = await this.buildSnapshot(productId);
    const payload = snapshot as unknown as Record<string, unknown>;
    const checksum = buildProductSnapshotChecksum(snapshot);

    const published = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, product.configurationItemId),
          eq(configurationVersions.status, 'PUBLISHED'),
        ),
      );

    await this.db.transaction(async (tx) => {
      for (const prev of published) {
        await tx
          .update(configurationVersions)
          .set({ status: 'SUPERSEDED', updatedAt: new Date() })
          .where(
            and(
              eq(configurationVersions.id, prev.id),
              eq(configurationVersions.tenantId, tenantId),
            ),
          );
      }

      await tx
        .update(configurationVersions)
        .set({
          status: 'PUBLISHED',
          payload,
          publishedBy: userId,
          publishedAt: new Date(),
          effectiveFrom: new Date(),
          checksum,
          supersedesVersionId: published[0]?.id ?? version.supersedesVersionId,
          updatedAt: new Date(),
        })
        .where(
          and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)),
        );

      if (product.businessStatus === 'DRAFT') {
        await tx
          .update(insuranceProducts)
          .set({
            businessStatus: 'ACTIVE',
            updatedBy: userId,
            updatedAt: new Date(),
          })
          .where(and(eq(insuranceProducts.id, productId), eq(insuranceProducts.tenantId, tenantId)));
      }
    });

    const [updated] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)),
      )
      .limit(1);

    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'INSURANCE_PRODUCT',
      resourceId: productId,
      result: 'SUCCESS',
      metadata: { versionId, superseded: published.map((p) => p.id), checksum },
    });

    return updated;
  }

  // ─── Templates ────────────────────────────────────────────────────────────

  async listTemplates() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(insuranceProductTemplates)
      .where(
        or(
          isNull(insuranceProductTemplates.tenantId),
          eq(insuranceProductTemplates.tenantId, tenantId),
        ),
      )
      .orderBy(asc(insuranceProductTemplates.code));
    return { items };
  }

  async createTemplate(dto: CreateTemplateDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();

    const existing = await this.db
      .select({ id: insuranceProductTemplates.id })
      .from(insuranceProductTemplates)
      .where(
        and(
          eq(insuranceProductTemplates.tenantId, tenantId),
          eq(insuranceProductTemplates.code, dto.code),
        ),
      )
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'Template code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const [row] = await this.db
      .insert(insuranceProductTemplates)
      .values({
        tenantId,
        code: dto.code,
        nameKey: dto.nameKey,
        descriptionKey: dto.descriptionKey ?? '',
        lobCode: dto.lobCode,
        status: dto.status ?? 'ACTIVE',
        sourceSnapshot: dto.sourceSnapshot ?? {},
        metadata: dto.metadata ?? {},
        createdBy: userId,
      })
      .returning();

    if (!row) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create template', 500);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'INSURANCE_TEMPLATE',
      resourceId: row.id,
      result: 'SUCCESS',
      metadata: { code: row.code },
    });

    return row;
  }

  async cloneTemplate(templateId: string, dto: CloneTemplateDto) {
    const { tenantId } = RequestContext.requirePrincipal();

    const [template] = await this.db
      .select()
      .from(insuranceProductTemplates)
      .where(
        and(
          eq(insuranceProductTemplates.id, templateId),
          or(
            isNull(insuranceProductTemplates.tenantId),
            eq(insuranceProductTemplates.tenantId, tenantId),
          ),
        ),
      )
      .limit(1);
    if (!template) notFound('Template not found');

    const lob = await this.findLob(tenantId, dto.lobId);
    const source = this.coerceSnapshot(template.sourceSnapshot, template.code, lob.code);

    const prepared = prepareTemplateClone({
      templateCode: template.code,
      newProductCode: dto.newProductCode,
      lobCode: lob.code,
      snapshot: source,
    });

    const created = await this.createProduct({
      code: dto.newProductCode,
      nameKey: dto.nameKey ?? (prepared.product.nameKey || template.nameKey),
      descriptionKey: prepared.product.descriptionKey || template.descriptionKey,
      lobId: dto.lobId,
      supportedCurrencies: prepared.product.supportedCurrencies,
      supportedLocales: prepared.product.supportedLocales,
      templateCode: template.code,
    });

    await this.applySnapshotStructure(created.product.id, prepared);

    await this.audit.write({
      action: 'CLONE',
      resourceType: 'INSURANCE_TEMPLATE',
      resourceId: templateId,
      result: 'SUCCESS',
      metadata: { productId: created.product.id, newProductCode: dto.newProductCode },
    });

    return this.getProduct(created.product.id);
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private coerceSnapshot(
    raw: Record<string, unknown>,
    fallbackCode: string,
    lobCode: string,
  ): ProductSnapshot {
    const product = (raw.product as Record<string, unknown> | undefined) ?? {};
    return {
      schemaVersion: 1,
      product: {
        id: typeof product.id === 'string' ? product.id : '',
        code: typeof product.code === 'string' ? product.code : fallbackCode,
        nameKey: typeof product.nameKey === 'string' ? product.nameKey : '',
        descriptionKey: typeof product.descriptionKey === 'string' ? product.descriptionKey : '',
        lobCode: typeof product.lobCode === 'string' ? product.lobCode : lobCode,
        businessStatus:
          product.businessStatus === 'ACTIVE' ||
          product.businessStatus === 'INACTIVE' ||
          product.businessStatus === 'RETIRED' ||
          product.businessStatus === 'DRAFT'
            ? product.businessStatus
            : 'DRAFT',
        supportedCurrencies: Array.isArray(product.supportedCurrencies)
          ? (product.supportedCurrencies as string[])
          : [],
        supportedLocales: Array.isArray(product.supportedLocales)
          ? (product.supportedLocales as string[])
          : [],
        pricingConfig:
          product.pricingConfig && typeof product.pricingConfig === 'object'
            ? (product.pricingConfig as Record<string, unknown>)
            : {},
        effectiveFrom: typeof product.effectiveFrom === 'string' ? product.effectiveFrom : null,
        effectiveTo: typeof product.effectiveTo === 'string' ? product.effectiveTo : null,
      },
      subClasses: Array.isArray(raw.subClasses)
        ? (raw.subClasses as ProductSnapshot['subClasses'])
        : [],
      covers: Array.isArray(raw.covers) ? (raw.covers as ProductSnapshot['covers']) : [],
      risks: Array.isArray(raw.risks) ? (raw.risks as ProductSnapshot['risks']) : [],
      fieldAssignments: Array.isArray(raw.fieldAssignments)
        ? (raw.fieldAssignments as ProductSnapshot['fieldAssignments'])
        : [],
    };
  }

  private async applySnapshotStructure(productId: string, snapshot: ProductSnapshot) {
    const { tenantId } = RequestContext.requirePrincipal();

    const subClassIdByCode = new Map<string, string>();
    for (const sub of snapshot.subClasses) {
      try {
        const created = await this.createSubClass(productId, {
          code: sub.code,
          nameKey: sub.nameKey,
          descriptionKey: sub.descriptionKey,
          displayOrder: sub.displayOrder,
        });
        subClassIdByCode.set(sub.code, created.id);
      } catch {
        // best effort
      }
    }

    const covers = await this.db
      .select()
      .from(insuranceCovers)
      .where(or(isNull(insuranceCovers.tenantId), eq(insuranceCovers.tenantId, tenantId)));
    const coverIdByCode = new Map(covers.map((c) => [c.code, c.id]));

    for (const cover of snapshot.covers) {
      const coverId = coverIdByCode.get(cover.coverCode);
      if (!coverId) continue;
      try {
        await this.createCoverAssignment(productId, {
          coverId,
          subClassId: cover.subClassCode
            ? (subClassIdByCode.get(cover.subClassCode) ?? null)
            : null,
          assignmentKind: cover.assignmentKind,
          mandatory: cover.mandatory,
          defaultSelected: cover.defaultSelected,
          displayOrder: cover.displayOrder,
          limitOverrides: cover.limitOverrides,
        });
      } catch {
        // best effort
      }
    }

    const riskTypes = await this.db
      .select()
      .from(insuranceRiskTypes)
      .where(or(isNull(insuranceRiskTypes.tenantId), eq(insuranceRiskTypes.tenantId, tenantId)));
    const riskIdByCode = new Map(riskTypes.map((r) => [r.code, r.id]));

    for (const risk of snapshot.risks) {
      const riskTypeId = riskIdByCode.get(risk.riskTypeCode) ?? risk.riskTypeId;
      if (!riskTypeId) continue;
      const known = riskTypes.find((r) => r.id === riskTypeId);
      if (!known) continue;
      try {
        await this.createProductRisk(productId, {
          riskTypeId: known.id,
          isPrimary: risk.isPrimary,
          displayOrder: risk.displayOrder,
          config: risk.config,
        });
      } catch {
        // best effort
      }
    }
  }

  private async findLob(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(insuranceLobs)
      .where(and(eq(insuranceLobs.id, id), eq(insuranceLobs.tenantId, tenantId)))
      .limit(1);
    if (!row) notFound('LOB not found');
    return row;
  }

  private async findProduct(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(insuranceProducts)
      .where(and(eq(insuranceProducts.id, id), eq(insuranceProducts.tenantId, tenantId)))
      .limit(1);
    if (!row) notFound('Product not found');
    return row;
  }

  private async findVersion(tenantId: string, configurationItemId: string, versionId: string) {
    const [version] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.id, versionId),
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, configurationItemId),
        ),
      )
      .limit(1);
    if (!version) notFound('Product version not found');
    return version;
  }
}
