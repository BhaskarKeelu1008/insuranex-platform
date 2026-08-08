import { Inject, Injectable } from '@nestjs/common';
import { checksumPayload } from '@insuranex/config-engine';
import {
  configurationItems,
  configurationVersions,
  fieldDefinitions,
  fieldOptions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, eq } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type { CreateFieldDto, UpdateFieldDto } from './configuration.dto';

@Injectable()
export class FieldsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const { tenantId } = RequestContext.requirePrincipal();
    const rows = await this.db
      .select({
        field: fieldDefinitions,
        item: configurationItems,
      })
      .from(fieldDefinitions)
      .innerJoin(
        configurationItems,
        eq(configurationItems.id, fieldDefinitions.configurationItemId),
      )
      .where(eq(fieldDefinitions.tenantId, tenantId))
      .orderBy(asc(configurationItems.code));

    return {
      items: rows.map((row) => ({
        ...row.field,
        code: row.item.code,
        name: row.item.name,
        description: row.item.description,
        scope: row.item.scope,
      })),
    };
  }

  async getById(fieldId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const row = await this.findField(tenantId, fieldId);
    const options = await this.db
      .select()
      .from(fieldOptions)
      .where(
        and(eq(fieldOptions.tenantId, tenantId), eq(fieldOptions.fieldDefinitionId, fieldId)),
      )
      .orderBy(asc(fieldOptions.sortOrder));
    return { ...row, options };
  }

  async create(dto: CreateFieldDto) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    const existing = await this.db
      .select({ id: configurationItems.id })
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.tenantId, tenantId),
          eq(configurationItems.componentType, 'FIELD'),
          eq(configurationItems.code, dto.code),
        ),
      )
      .limit(1);
    if (existing[0]) {
      throw new AppError('CONFLICT', 'Field code already exists in this tenant', 409);
    }

    const payload = {
      technicalType: dto.technicalType,
      semanticType: dto.semanticType,
      label: dto.label,
      required: dto.required ?? false,
      readOnly: dto.readOnly ?? false,
      visible: dto.visible ?? true,
      defaultValue: dto.defaultValue ?? null,
      optionsSource: dto.optionsSource ?? 'STATIC',
      libraryTier: dto.libraryTier ?? 'TENANT',
      validation: dto.validation ?? {},
      formatting: dto.formatting ?? {},
      translations: dto.translations ?? {},
    };

    const result = await this.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(configurationItems)
        .values({
          tenantId,
          scope: 'TENANT',
          componentType: 'FIELD',
          code: dto.code,
          name: dto.name,
          description: dto.description ?? '',
          metadata: dto.metadata ?? {},
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();

      if (!item) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create field item', 500);
      }

      const [version] = await tx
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

      const labelKey = `field.${dto.code}.label`;
      const descriptionKey = `field.${dto.code}.description`;

      const [field] = await tx
        .insert(fieldDefinitions)
        .values({
          tenantId,
          configurationItemId: item.id,
          technicalType: dto.technicalType,
          semanticType: dto.semanticType,
          label: dto.label,
          labelKey,
          descriptionKey,
          translations: dto.translations ?? {},
          required: dto.required ?? false,
          readOnly: dto.readOnly ?? false,
          visible: dto.visible ?? true,
          defaultValue: dto.defaultValue,
          validation: dto.validation ?? {},
          optionsSource: dto.optionsSource ?? 'STATIC',
          formatting: dto.formatting ?? {},
          libraryTier: dto.libraryTier ?? 'TENANT',
          metadata: dto.metadata ?? {},
        })
        .returning();

      if (!field || !version) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create field definition', 500);
      }

      if (dto.options?.length) {
        await tx.insert(fieldOptions).values(
          dto.options.map((opt, index) => ({
            tenantId,
            fieldDefinitionId: field.id,
            value: opt.value,
            label: opt.label,
            sortOrder: opt.sortOrder ?? index,
          })),
        );
      }

      return { item, version, field };
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'FIELD',
      resourceId: result.field.id,
      result: 'SUCCESS',
      metadata: { code: dto.code, configurationItemId: result.item.id },
    });

    return result;
  }

  async update(fieldId: string, dto: UpdateFieldDto) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    const current = await this.findField(tenantId, fieldId);

    const [draft] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, current.configurationItemId),
          eq(configurationVersions.status, 'DRAFT'),
        ),
      )
      .limit(1);

    if (!draft) {
      throw new AppError(
        'IMMUTABLE',
        'No DRAFT version available; create a new configuration version first',
        409,
      );
    }

    const [updatedField] = await this.db
      .update(fieldDefinitions)
      .set({
        ...(dto.technicalType !== undefined ? { technicalType: dto.technicalType } : {}),
        ...(dto.semanticType !== undefined ? { semanticType: dto.semanticType } : {}),
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.required !== undefined ? { required: dto.required } : {}),
        ...(dto.readOnly !== undefined ? { readOnly: dto.readOnly } : {}),
        ...(dto.visible !== undefined ? { visible: dto.visible } : {}),
        ...(dto.defaultValue !== undefined ? { defaultValue: dto.defaultValue } : {}),
        ...(dto.optionsSource !== undefined ? { optionsSource: dto.optionsSource } : {}),
        ...(dto.libraryTier !== undefined ? { libraryTier: dto.libraryTier } : {}),
        ...(dto.validation !== undefined ? { validation: dto.validation } : {}),
        ...(dto.formatting !== undefined ? { formatting: dto.formatting } : {}),
        ...(dto.translations !== undefined ? { translations: dto.translations } : {}),
        ...(dto.metadata !== undefined ? { metadata: dto.metadata } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(fieldDefinitions.id, fieldId), eq(fieldDefinitions.tenantId, tenantId)))
      .returning();

    if (dto.name !== undefined || dto.description !== undefined) {
      await this.db
        .update(configurationItems)
        .set({
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(configurationItems.id, current.configurationItemId),
            eq(configurationItems.tenantId, tenantId),
          ),
        );
    }

    const [fieldAfter] = await this.db
      .select()
      .from(fieldDefinitions)
      .where(eq(fieldDefinitions.id, fieldId))
      .limit(1);

    const payload = {
      technicalType: fieldAfter?.technicalType,
      semanticType: fieldAfter?.semanticType,
      label: fieldAfter?.label,
      required: fieldAfter?.required,
      readOnly: fieldAfter?.readOnly,
      visible: fieldAfter?.visible,
      defaultValue: fieldAfter?.defaultValue,
      optionsSource: fieldAfter?.optionsSource,
      libraryTier: fieldAfter?.libraryTier,
      validation: fieldAfter?.validation,
      formatting: fieldAfter?.formatting,
      translations: fieldAfter?.translations,
    };

    await this.db
      .update(configurationVersions)
      .set({
        payload,
        checksum: checksumPayload(payload),
        updatedAt: new Date(),
      })
      .where(and(eq(configurationVersions.id, draft.id), eq(configurationVersions.tenantId, tenantId)));

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'FIELD',
      resourceId: fieldId,
      result: 'SUCCESS',
    });

    return updatedField;
  }

  private async findField(tenantId: string, fieldId: string) {
    const [row] = await this.db
      .select({
        field: fieldDefinitions,
        item: configurationItems,
      })
      .from(fieldDefinitions)
      .innerJoin(
        configurationItems,
        eq(configurationItems.id, fieldDefinitions.configurationItemId),
      )
      .where(and(eq(fieldDefinitions.id, fieldId), eq(fieldDefinitions.tenantId, tenantId)))
      .limit(1);

    if (!row) {
      throw new AppError('NOT_FOUND', 'Field not found', 404);
    }

    return {
      ...row.field,
      code: row.item.code,
      name: row.item.name,
      description: row.item.description,
      scope: row.item.scope,
    };
  }
}
