import {
  assertConfigStatusTransition,
  checksumPayload,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
} from '@insuranex/config-engine';
import { MESSAGE_KEYS } from '@insuranex/experience-engine';
import { assertFormSchema, resolveForm, validateFormValues, type FormSchema } from '@insuranex/form-engine';
import {
  configurationItems,
  configurationVersions,
  fieldDefinitions,
  fieldOptions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import { ExperienceService } from '../experience/experience.service';

@Injectable()
export class FormsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly experience: ExperienceService,
  ) {}

  async list() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(configurationItems)
      .where(
        and(eq(configurationItems.tenantId, tenantId), eq(configurationItems.componentType, 'FORM')),
      )
      .orderBy(asc(configurationItems.code));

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
        publishedVersion: versions
          .filter((v) => v.configurationItemId === item.id && v.status === 'PUBLISHED')
          .sort((a, b) => b.versionNumber - a.versionNumber)[0],
      })),
    };
  }

  async getById(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const item = await this.findFormItem(tenantId, id);
    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, id),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));
    return { ...item, versions };
  }

  async create(dto: { code: string; name: string; description?: string; schema?: FormSchema }) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    const existing = await this.db
      .select({ id: configurationItems.id })
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.tenantId, tenantId),
          eq(configurationItems.componentType, 'FORM'),
          eq(configurationItems.code, dto.code),
        ),
      )
      .limit(1);
    if (existing[0]) {
      throw new AppError(
        'DUPLICATE_RESOURCE',
        'Form code already exists',
        409,
        undefined,
        MESSAGE_KEYS.DUPLICATE_RESOURCE,
      );
    }

    const schema = assertFormSchema(dto.schema ?? { schemaVersion: 1, sections: [] });
    const payload = schema as unknown as Record<string, unknown>;

    const result = await this.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(configurationItems)
        .values({
          tenantId,
          scope: 'TENANT',
          componentType: 'FORM',
          code: dto.code,
          name: dto.name,
          description: dto.description ?? '',
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      if (!item) {
        throw new AppError('INTERNAL_ERROR', 'Failed to create form', 500);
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
      return { item, version };
    });

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'FORM',
      resourceId: result.item.id,
      result: 'SUCCESS',
      metadata: { code: dto.code },
    });

    return this.experience.localizedSuccess('FORM_CREATED', result);
  }

  async updateDraft(id: string, dto: { name?: string; description?: string; schema?: FormSchema }) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    const item = await this.findFormItem(tenantId, id);

    const [draft] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, id),
          eq(configurationVersions.status, 'DRAFT'),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber))
      .limit(1);

    if (!draft || !isMutableConfigStatus(draft.status as ConfigStatus)) {
      throw new AppError(
        'CONFIGURATION_IMMUTABLE',
        'No mutable draft version available',
        409,
        undefined,
        MESSAGE_KEYS.CONFIGURATION_IMMUTABLE,
      );
    }

    if (dto.name || dto.description !== undefined) {
      await this.db
        .update(configurationItems)
        .set({
          name: dto.name ?? item.name,
          description: dto.description ?? item.description,
          updatedBy: userId,
          updatedAt: new Date(),
        })
        .where(and(eq(configurationItems.id, id), eq(configurationItems.tenantId, tenantId)));
    }

    if (dto.schema) {
      const schema = assertFormSchema(dto.schema);
      const payload = schema as unknown as Record<string, unknown>;
      await this.db
        .update(configurationVersions)
        .set({
          payload,
          checksum: checksumPayload(payload),
          updatedAt: new Date(),
        })
        .where(
          and(eq(configurationVersions.id, draft.id), eq(configurationVersions.tenantId, tenantId)),
        );
    }

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'FORM',
      resourceId: id,
      result: 'SUCCESS',
    });

    return this.experience.localizedSuccess('FORM_UPDATED', await this.getById(id));
  }

  async validate(id: string, values?: Record<string, unknown>) {
    const resolved = await this.resolveRuntimeForm(id, 'draft', values ?? {});
    const errors = validateFormValues(resolved.form, values ?? {});
    const { context, catalog } = await this.experience.resolveRuntime();
    return {
      valid: errors.length === 0,
      errors: errors.map((e) => ({
        ...e,
        message: this.experience.localizeMessage(
          e.messageKey === 'validation.required' ? 'VALIDATION_REQUIRED' : 'VALIDATION_INVALID',
          catalog,
          context.locale,
          context.defaultLocale,
          e.variables,
        ).message,
      })),
      form: resolved.form,
    };
  }

  async createVersion(id: string) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findFormItem(tenantId, id);

    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, id),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));

    const latest = versions[0];
    if (!latest) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Form version not found', 404, undefined, MESSAGE_KEYS.RESOURCE_NOT_FOUND);
    }

    const sourcePayload = latest.payload;
    const nextNumber = (latest.versionNumber ?? 0) + 1;

    const [version] = await this.db
      .insert(configurationVersions)
      .values({
        tenantId,
        configurationItemId: id,
        versionNumber: nextNumber,
        status: 'DRAFT',
        payload: sourcePayload,
        checksum: checksumPayload(sourcePayload),
        createdBy: userId,
      })
      .returning();

    await this.audit.write({
      action: 'CREATE_VERSION',
      resourceType: 'FORM',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { versionNumber: nextNumber },
    });

    return { version };
  }

  async listVersions(id: string) {
    const detail = await this.getById(id);
    return { items: detail.versions };
  }

  async transition(id: string, versionId: string, toStatus: ConfigStatus) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;
    await this.findFormItem(tenantId, id);

    const [version] = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.id, versionId),
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, id),
        ),
      )
      .limit(1);

    if (!version) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Version not found', 404, undefined, MESSAGE_KEYS.RESOURCE_NOT_FOUND);
    }

    if (isPublishedLocked(version.status as ConfigStatus) && toStatus !== 'SUPERSEDED' && toStatus !== 'RETIRED') {
      throw new AppError(
        'CONFIGURATION_IMMUTABLE',
        'Published configuration is immutable',
        409,
        undefined,
        MESSAGE_KEYS.CONFIGURATION_IMMUTABLE,
      );
    }

    try {
      assertConfigStatusTransition(version.status as ConfigStatus, toStatus);
    } catch {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `Cannot transition from ${version.status} to ${toStatus}`,
        400,
        undefined,
        MESSAGE_KEYS.INVALID_STATUS_TRANSITION,
      );
    }

    if (toStatus === 'PUBLISHED') {
      await this.db
        .update(configurationVersions)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(configurationVersions.tenantId, tenantId),
            eq(configurationVersions.configurationItemId, id),
            eq(configurationVersions.status, 'PUBLISHED'),
          ),
        );
    }

    const [updated] = await this.db
      .update(configurationVersions)
      .set({
        status: toStatus,
        publishedAt: toStatus === 'PUBLISHED' ? new Date() : version.publishedAt,
        publishedBy: toStatus === 'PUBLISHED' ? userId : version.publishedBy,
        validatedAt: toStatus === 'VALIDATED' ? new Date() : version.validatedAt,
        validatedBy: toStatus === 'VALIDATED' ? userId : version.validatedBy,
        approvedAt: toStatus === 'APPROVED' ? new Date() : version.approvedAt,
        approvedBy: toStatus === 'APPROVED' ? userId : version.approvedBy,
        updatedAt: new Date(),
      })
      .where(and(eq(configurationVersions.id, versionId), eq(configurationVersions.tenantId, tenantId)))
      .returning();

    await this.audit.write({
      action: 'TRANSITION',
      resourceType: 'FORM',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { versionId, from: version.status, to: toStatus },
    });

    return { version: updated };
  }

  async getRuntime(id: string, mode: 'draft' | 'published' = 'published') {
    return this.resolveRuntimeForm(id, mode, {});
  }

  private async resolveRuntimeForm(
    id: string,
    mode: 'draft' | 'published',
    values: Record<string, unknown>,
  ) {
    const { tenantId } = RequestContext.requirePrincipal();
    const item = await this.findFormItem(tenantId, id);

    const versions = await this.db
      .select()
      .from(configurationVersions)
      .where(
        and(
          eq(configurationVersions.tenantId, tenantId),
          eq(configurationVersions.configurationItemId, id),
        ),
      )
      .orderBy(desc(configurationVersions.versionNumber));

    const version =
      mode === 'published'
        ? versions.find((v) => v.status === 'PUBLISHED')
        : versions.find((v) => v.status === 'DRAFT') ?? versions[0];

    if (!version) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Form version not found', 404, undefined, MESSAGE_KEYS.RESOURCE_NOT_FOUND);
    }

    const schema = assertFormSchema(version.payload);
    const definitions = await this.loadDefinitions(tenantId, schema);
    const form = resolveForm(item.code, item.name, schema, definitions, values);

    return { item, version, schema, definitions, form };
  }

  private async loadDefinitions(tenantId: string, schema: FormSchema) {
    const codes = new Set<string>();
    for (const section of schema.sections) {
      for (const field of section.fields) {
        if (field.fieldCode) codes.add(field.fieldCode);
      }
    }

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
      .where(eq(fieldDefinitions.tenantId, tenantId));

    const options = await this.db
      .select()
      .from(fieldOptions)
      .where(eq(fieldOptions.tenantId, tenantId))
      .orderBy(asc(fieldOptions.sortOrder));

    const map: Record<string, import('@insuranex/form-engine').FieldDefinitionRef> = {};
    for (const row of rows) {
      if (!codes.has(row.item.code)) continue;
      const fieldOpts = options.filter((o) => o.fieldDefinitionId === row.field.id);
      map[row.item.code] = {
        code: row.item.code,
        technicalType: row.field.technicalType,
        semanticType: row.field.semanticType,
        labelKey: row.field.labelKey || `field.${row.item.code}.label`,
        descriptionKey: row.field.descriptionKey || undefined,
        translations: row.field.translations ?? {},
        validation: (row.field.validation ?? {}) as never,
        optionsSource: row.field.optionsSource as 'STATIC' | 'REFERENCE',
        options: fieldOpts.map((o, index) => ({
          code: o.value,
          labelKey: `field.${row.item.code}.option.${o.value}`,
          label: o.label,
          order: o.sortOrder ?? index,
          status: 'ACTIVE' as const,
        })),
        defaultValue: row.field.defaultValue,
      };
    }
    return map;
  }

  private async findFormItem(tenantId: string, id: string) {
    const [item] = await this.db
      .select()
      .from(configurationItems)
      .where(
        and(
          eq(configurationItems.id, id),
          eq(configurationItems.tenantId, tenantId),
          eq(configurationItems.componentType, 'FORM'),
        ),
      )
      .limit(1);
    if (!item) {
      throw new AppError('RESOURCE_NOT_FOUND', 'Form not found', 404, undefined, MESSAGE_KEYS.RESOURCE_NOT_FOUND);
    }
    return item;
  }
}
