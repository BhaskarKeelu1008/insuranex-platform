import { Inject, Injectable } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  checksumPayload,
  detectDependencyCycle,
  isMutableConfigStatus,
  isPublishedLocked,
  validateConfigurationDraft,
  type ConfigStatus,
} from '@insuranex/config-engine';
import {
  configurationDependencies,
  configurationItems,
  configurationVersions,
  fieldDefinitions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type { CreateConfigurationDto, UpdateConfigurationDraftDto } from './configuration.dto';

@Injectable()
export class ConfigurationService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(filters?: { componentType?: string; q?: string }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const rows = await this.db
      .select()
      .from(configurationItems)
      .where(eq(configurationItems.tenantId, tenantId))
      .orderBy(asc(configurationItems.code));

    let items = rows;
    if (filters?.componentType) {
      items = items.filter((i) => i.componentType === filters.componentType);
    }
    if (filters?.q) {
      const q = filters.q.toLowerCase();
      items = items.filter(
        (i) => i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q),
      );
    }

    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(eq(configurationVersions.tenantId, tenantId));

    return {
      items: items.map((item) => ({
        ...item,
        latestVersion: versions
          .filter((v) => v.configurationItemId === item.id)
          .sort((a, b) => b.versionNumber - a.versionNumber)[0],
      })),
    };
  }

  async getById(itemId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const item = await this.findItem(tenantId, itemId);
    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));

    const deps = await this.db
      .select()
      .from(configurationDependencies)
      .where(
        and(
          eq(configurationDependencies.tenantId, tenantId),
          inArray(
            configurationDependencies.fromVersionId,
            versions.map((v) => v.id).length ? versions.map((v) => v.id) : ['00000000-0000-0000-0000-000000000000'],
          ),
        ),
      );

    return { ...item, versions, dependencies: deps };
  }

  async create(dto: CreateConfigurationDto) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    if (dto.inheritsFromItemId) {
      await this.findItem(tenantId, dto.inheritsFromItemId);
    }

    const existing = await this.db
      .select({ id: configurationItems.id })
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.tenantId, tenantId),
          eq(configurationItems.componentType, dto.componentType),
          eq(configurationItems.code, dto.code),
        ),
      )
      .limit(1);
    if (existing[0]) {
      throw new AppError('CONFLICT', 'Configuration code already exists for this type', 409);
    }

    const payload = dto.payload ?? {};
    const [item] = await this.db
      .insert(configurationItems)
      .values({
        tenantId,
        scope: dto.scope,
        componentType: dto.componentType,
        code: dto.code,
        name: dto.name,
        description: dto.description ?? '',
        inheritsFromItemId: dto.inheritsFromItemId,
        metadata: dto.metadata ?? {},
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (!item) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create configuration item', 500);
    }

    const [version] = await this.db
      .insert(configurationVersions)
      .values({
        tenantId,
        configurationItemId: item.id,
        versionNumber: 1,
        status: 'DRAFT',
        payload,
        checksum: checksumPayload(payload),
        createdBy: userId,
      })
      .returning();

    if (!version) {
      throw new AppError('INTERNAL_ERROR', 'Failed to create configuration version', 500);
    }

    if (dto.dependencyItemIds?.length) {
      await this.replaceDependencies(tenantId, version.id, item.id, dto.dependencyItemIds);
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'CONFIGURATION',
      resourceId: item.id,
      result: 'SUCCESS',
      metadata: { code: item.code, versionId: version.id },
    });

    return { item, version };
  }

  async updateDraft(itemId: string, dto: UpdateConfigurationDraftDto) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findItem(tenantId, itemId);
    const draft = await this.requireLatestMutableVersion(tenantId, itemId);

    const before = { ...draft };
    const payload = dto.payload ?? draft.payload;
    const [updatedVersion] = await this.db
      .update(configurationVersions)
      .set({
        payload,
        checksum: checksumPayload(payload),
        status: draft.status === 'VALIDATED' ? 'DRAFT' : draft.status,
        updatedAt: new Date(),
      })
      .where(and(eq(configurationVersions.id, draft.id), eq(configurationVersions.tenantId, tenantId)))
      .returning();

    const [updatedItem] = await this.db
      .update(configurationItems)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.metadata !== undefined ? { metadata: dto.metadata } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(configurationItems.id, itemId), eq(configurationItems.tenantId, tenantId)))
      .returning();

    if (dto.dependencyItemIds) {
      await this.replaceDependencies(tenantId, draft.id, itemId, dto.dependencyItemIds);
    }

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'CONFIGURATION',
      resourceId: itemId,
      result: 'SUCCESS',
      metadata: { beforeStatus: before.status, after: updatedVersion?.status },
    });

    return { item: updatedItem, version: updatedVersion };
  }

  async listVersions(itemId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.findItem(tenantId, itemId);
    const items = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));
    return { items };
  }

  async createVersion(itemId: string) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findItem(tenantId, itemId);

    const [latest] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber))
      .limit(1);

    if (!latest) {
      throw new AppError('NOT_FOUND', 'No versions found', 404);
    }

    const openDraft = await this.db
      .select({ id: configurationVersions.id })
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
          eq(configurationVersions.status, 'DRAFT'),
        ),
      )
      .limit(1);
    if (openDraft[0]) {
      throw new AppError('CONFLICT', 'A DRAFT version already exists; edit it instead', 409);
    }

    const [created] = await this.db
      .insert(configurationVersions)
      .values({
        tenantId,
        configurationItemId: itemId,
        versionNumber: latest.versionNumber + 1,
        status: 'DRAFT',
        payload: latest.payload,
        checksum: checksumPayload(latest.payload),
        supersedesVersionId: latest.status === 'PUBLISHED' ? latest.id : latest.supersedesVersionId,
        createdBy: userId,
      })
      .returning();

    await this.audit.write({
      action: 'VERSION_CREATE',
      resourceType: 'CONFIGURATION',
      resourceId: itemId,
      result: 'SUCCESS',
      metadata: { versionId: created?.id, versionNumber: created?.versionNumber },
    });

    return created;
  }

  async validate(itemId: string, versionId?: string) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    const item = await this.findItem(tenantId, itemId);
    const version = versionId
      ? await this.findVersion(tenantId, itemId, versionId)
      : await this.requireLatestMutableVersion(tenantId, itemId);

    const result = validateConfigurationDraft({
      code: item.code,
      name: item.name,
      scope: item.scope,
      componentType: item.componentType,
      status: version.status as ConfigStatus,
      payload: version.payload,
    });

    const deps = await this.db
      .select()
      .from(configurationDependencies)
      .where(
        and(
          eq(configurationDependencies.tenantId, tenantId),
          eq(configurationDependencies.fromVersionId, version.id),
        ),
      );

    for (const dep of deps) {
      try {
        await this.findItem(tenantId, dep.toItemId);
      } catch {
        result.issues.push({
          code: 'MISSING_DEPENDENCY',
          message: `Dependency item ${dep.toItemId} does not exist in this tenant`,
          path: 'dependencies',
        });
        result.valid = false;
      }
    }

    const allDeps = await this.db
      .select({
        fromItemId: configurationVersions.configurationItemId,
        toItemId: configurationDependencies.toItemId,
      })
      .from(configurationDependencies)
      .innerJoin(
        configurationVersions,
        eq(configurationVersions.id, configurationDependencies.fromVersionId),
      )
      .where(eq(configurationDependencies.tenantId, tenantId));

    if (
      detectDependencyCycle(
        allDeps.map((d) => ({ fromId: d.fromItemId, toId: d.toItemId })),
        item.id,
      )
    ) {
      result.issues.push({
        code: 'CIRCULAR_DEPENDENCY',
        message: 'Circular configuration dependency detected',
        path: 'dependencies',
      });
      result.valid = false;
    }

    if (!result.valid) {
      await this.audit.write({
        action: 'VALIDATE',
        resourceType: 'CONFIGURATION',
        resourceId: itemId,
        result: 'FAILURE',
        metadata: { issues: result.issues },
      });
      return { valid: false, issues: result.issues, version };
    }

    assertConfigStatusTransition(version.status as ConfigStatus, 'VALIDATED');
    const [updated] = await this.db
      .update(configurationVersions)
      .set({
        status: 'VALIDATED',
        validatedBy: userId,
        validatedAt: new Date(),
        checksum: checksumPayload(version.payload),
        updatedAt: new Date(),
      })
      .where(and(eq(configurationVersions.id, version.id), eq(configurationVersions.tenantId, tenantId)))
      .returning();

    await this.audit.write({
      action: 'VALIDATE',
      resourceType: 'CONFIGURATION',
      resourceId: itemId,
      result: 'SUCCESS',
      metadata: { versionId: version.id },
    });

    return { valid: true, issues: [], version: updated };
  }

  async transition(itemId: string, versionId: string, toStatus: ConfigStatus) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findItem(tenantId, itemId);
    const version = await this.findVersion(tenantId, itemId, versionId);
    assertConfigStatusTransition(version.status as ConfigStatus, toStatus);

    if (toStatus === 'PUBLISHED') {
      return this.publish(itemId, versionId);
    }

    const patch: Partial<typeof configurationVersions.$inferInsert> = {
      status: toStatus,
      updatedAt: new Date(),
    };
    if (toStatus === 'APPROVED') {
      patch.approvedBy = userId;
      patch.approvedAt = new Date();
    }

    const [updated] = await this.db
      .update(configurationVersions)
      .set(patch)
      .where(and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)))
      .returning();

    const action =
      toStatus === 'UAT'
        ? 'SUBMIT'
        : toStatus === 'APPROVED'
          ? 'APPROVE'
          : toStatus === 'RETIRED'
            ? 'RETIRE'
            : 'UPDATE';

    await this.audit.write({
      action,
      resourceType: 'CONFIGURATION',
      resourceId: itemId,
      result: 'SUCCESS',
      metadata: { from: version.status, to: toStatus, versionId },
    });

    return updated;
  }

  async publish(itemId: string, versionId: string) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findItem(tenantId, itemId);
    const version = await this.findVersion(tenantId, itemId, versionId);

    if (isPublishedLocked(version.status as ConfigStatus) && version.status === 'PUBLISHED') {
      throw new AppError('IMMUTABLE', 'Published configuration cannot be overwritten', 409);
    }

    assertConfigStatusTransition(version.status as ConfigStatus, 'PUBLISHED');

    const published = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
          eq(configurationVersions.status, 'PUBLISHED'),
        ),
      );

    await this.db.transaction(async (tx) => {
      for (const prev of published) {
        await tx
          .update(configurationVersions)
          .set({ status: 'SUPERSEDED', updatedAt: new Date() })
          .where(and(eq(configurationVersions.id, prev.id), eq(configurationVersions.tenantId, tenantId)));
      }

      await tx
        .update(configurationVersions)
        .set({
          status: 'PUBLISHED',
          publishedBy: userId,
          publishedAt: new Date(),
          effectiveFrom: new Date(),
          checksum: checksumPayload(version.payload),
          supersedesVersionId: published[0]?.id ?? version.supersedesVersionId,
          updatedAt: new Date(),
        })
        .where(and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)));
    });

    // Sync field definition relational row from published payload when FIELD
    const item = await this.findItem(tenantId, itemId);
    if (item.componentType === 'FIELD') {
      await this.syncFieldFromPayload(tenantId, itemId, version.payload);
    }

    const [updated] = await this.db
      .select()
      .from(configurationVersions)
      .where(and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)))
      .limit(1);

    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'CONFIGURATION',
      resourceId: itemId,
      result: 'SUCCESS',
      metadata: { versionId, superseded: published.map((p) => p.id) },
    });

    return updated;
  }

  async assertNotOverwritePublished(tenantId: string, versionId: string) {
    const [version] = await this.db
      .select()
      .from(configurationVersions)
      .where(and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)))
      .limit(1);
    if (version && isPublishedLocked(version.status as ConfigStatus)) {
      throw new AppError('IMMUTABLE', 'Published configuration cannot be destructively modified', 409);
    }
  }

  private async syncFieldFromPayload(
    tenantId: string,
    itemId: string,
    payload: Record<string, unknown>,
  ) {
    const [field] = await this.db
      .select()
      .from(fieldDefinitions)
      .where(
        and(eq(fieldDefinitions.tenantId, tenantId), eq(fieldDefinitions.configurationItemId, itemId)),
      )
      .limit(1);
    if (!field) return;

    await this.db
      .update(fieldDefinitions)
      .set({
        ...(typeof payload.technicalType === 'string'
          ? { technicalType: payload.technicalType as typeof field.technicalType }
          : {}),
        ...(typeof payload.semanticType === 'string' ? { semanticType: payload.semanticType } : {}),
        ...(typeof payload.label === 'string' ? { label: payload.label } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(fieldDefinitions.id, field.id), eq(fieldDefinitions.tenantId, tenantId)));
  }

  private async replaceDependencies(
    tenantId: string,
    versionId: string,
    fromItemId: string,
    dependencyItemIds: string[],
  ) {
    const unique = [...new Set(dependencyItemIds)];
    if (unique.includes(fromItemId)) {
      throw new AppError('INVALID_DEPENDENCY', 'Configuration cannot depend on itself', 400);
    }
    for (const id of unique) {
      await this.findItem(tenantId, id);
    }

    await this.db
      .delete(configurationDependencies)
      .where(
        and(
          eq(configurationDependencies.tenantId, tenantId),
          eq(configurationDependencies.fromVersionId, versionId),
        ),
      );

    if (unique.length) {
      await this.db.insert(configurationDependencies).values(
        unique.map((toItemId) => ({
          tenantId,
          fromVersionId: versionId,
          toItemId,
          dependencyType: 'REFERENCES' as const,
        })),
      );
    }
  }

  private async findItem(tenantId: string, itemId: string) {
    const [item] = await this.db
      .select()
      .from(configurationItems)
      .where(and(eq(configurationItems.id, itemId), eq(configurationItems.tenantId, tenantId)))
      .limit(1);
    if (!item) {
      throw new AppError('NOT_FOUND', 'Configuration not found', 404);
    }
    return item;
  }

  private async findVersion(tenantId: string, itemId: string, versionId: string) {
    const [version] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.id, versionId),
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
        ),
      )
      .limit(1);
    if (!version) {
      throw new AppError('NOT_FOUND', 'Configuration version not found', 404);
    }
    return version;
  }

  private async requireLatestMutableVersion(tenantId: string, itemId: string) {
    const [version] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, itemId),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber))
      .limit(1);

    if (!version) {
      throw new AppError('NOT_FOUND', 'Configuration version not found', 404);
    }
    if (!isMutableConfigStatus(version.status as ConfigStatus)) {
      throw new AppError(
        'IMMUTABLE',
        'Latest version is not editable; create a new version first',
        409,
      );
    }
    return version;
  }
}
