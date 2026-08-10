import {
  buildCatalog,
  buildExperienceContext,
  DEFAULT_CURRENCY_USD,
  DEFAULT_THEME,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  mergeCatalogs,
  MESSAGE_KEYS,
  translate,
  validateTheme,
  type CurrencyPresentation,
  type ExperienceContext,
  type MessageCode,
  type TenantTheme,
  type TranslationCatalog,
} from '@insuranex/experience-engine';
import {
  tenantExperience,
  tenantLocales,
  tenants,
  translations,
  users,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';

@Injectable()
export class ExperienceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  /**
   * Pre-auth branding for login / white-label shell.
   * Returns presentation-only theme + branding for a tenant code.
   */
  async getPublicBranding(tenantCode: string) {
    const code = tenantCode.trim().toLowerCase();
    const [tenant] = await this.db.select().from(tenants).where(eq(tenants.code, code)).limit(1);
    // ACTIVE for normal login; PROVISIONING so invitation-accept / initial login during
    // setup can still render tenant branding before activation completes.
    if (!tenant || (tenant.status !== 'ACTIVE' && tenant.status !== 'PROVISIONING')) {
      return {
        found: false as const,
        tenantCode: code,
        name: null,
        defaultLocale: 'en-US',
        theme: DEFAULT_THEME,
      };
    }

    const [exp] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenant.id))
      .limit(1);

    let theme = DEFAULT_THEME;
    if (exp?.theme && Object.keys(exp.theme).length) {
      try {
        theme = validateTheme(exp.theme);
      } catch {
        theme = DEFAULT_THEME;
      }
    }

    return {
      found: true as const,
      tenantCode: tenant.code,
      name: tenant.name,
      defaultLocale: exp?.defaultLocale ?? 'en-US',
      theme,
    };
  }

  async getExperience(): Promise<{
    context: ExperienceContext;
    translations: TranslationCatalog;
  }> {
    const { context, catalog } = await this.resolveRuntime();
    return { context, translations: catalog };
  }

  async getLocales() {
    const { tenantId } = RequestContext.requirePrincipal();
    const rows = await this.db
      .select()
      .from(tenantLocales)
      .where(eq(tenantLocales.tenantId, tenantId));
    const [exp] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenantId))
      .limit(1);
    return {
      supportedLocales: rows.filter((r) => r.enabled).map((r) => r.locale),
      defaultLocale: exp?.defaultLocale ?? 'en-US',
      allowAcceptLanguage: exp?.allowAcceptLanguage ?? false,
    };
  }

  async getTranslations(locale?: string) {
    const { catalog, context } = await this.resolveRuntime();
    const loc = locale ?? context.locale;
    return {
      locale: loc,
      messages: catalog[loc] ?? {},
      catalog,
    };
  }

  async getTheme() {
    const { context } = await this.resolveRuntime();
    return context.theme;
  }

  async getCurrency() {
    const { context } = await this.resolveRuntime();
    return context.currency;
  }

  async updateExperience(input: {
    defaultLocale?: string;
    timezone?: string;
    supportedLocales?: string[];
    currency?: CurrencyPresentation;
    numberFormat?: Record<string, unknown>;
    dateFormat?: Record<string, unknown>;
    theme?: unknown;
    allowAcceptLanguage?: boolean;
  }) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    let theme: TenantTheme | undefined;
    if (input.theme !== undefined) {
      try {
        theme = validateTheme(input.theme);
      } catch (err) {
        throw new AppError(
          'VALIDATION_INVALID',
          err instanceof Error ? err.message : 'Invalid theme',
          400,
          undefined,
          MESSAGE_KEYS.VALIDATION_INVALID,
        );
      }
    }

    const [existing] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenantId))
      .limit(1);

    if (!existing) {
      await this.db.insert(tenantExperience).values({
        tenantId,
        defaultLocale: input.defaultLocale ?? 'en-US',
        timezone: input.timezone ?? 'UTC',
        currency: (input.currency ?? DEFAULT_CURRENCY_USD) as unknown as Record<string, unknown>,
        numberFormat: input.numberFormat ?? {},
        dateFormat: input.dateFormat ?? {},
        theme: (theme ?? DEFAULT_THEME) as unknown as Record<string, unknown>,
        allowAcceptLanguage: input.allowAcceptLanguage ?? false,
      });
    } else {
      await this.db
        .update(tenantExperience)
        .set({
          defaultLocale: input.defaultLocale ?? existing.defaultLocale,
          timezone: input.timezone ?? existing.timezone,
          currency: (input.currency ?? existing.currency) as Record<string, unknown>,
          numberFormat: (input.numberFormat ?? existing.numberFormat) as Record<string, unknown>,
          dateFormat: (input.dateFormat ?? existing.dateFormat) as Record<string, unknown>,
          theme: (theme ?? existing.theme) as Record<string, unknown>,
          allowAcceptLanguage: input.allowAcceptLanguage ?? existing.allowAcceptLanguage,
          updatedAt: new Date(),
        })
        .where(and(eq(tenantExperience.tenantId, tenantId), eq(tenantExperience.id, existing.id)));
    }

    if (input.supportedLocales) {
      await this.db.delete(tenantLocales).where(eq(tenantLocales.tenantId, tenantId));
      if (input.supportedLocales.length) {
        await this.db.insert(tenantLocales).values(
          input.supportedLocales.map((locale) => ({
            tenantId,
            locale,
            enabled: true,
          })),
        );
      }
    }

    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'EXPERIENCE',
      resourceId: tenantId,
      result: 'SUCCESS',
      metadata: { fields: Object.keys(input) },
      tenantId,
      actorUserId: userId,
    });

    return this.localizedSuccess('EXPERIENCE_UPDATED', await this.getExperience());
  }

  async upsertTranslation(input: { locale: string; key: string; value: string }) {
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    const existing = await this.db
      .select()
      .from(translations)
      .where(
        and(
          eq(translations.tenantId, tenantId),
          eq(translations.locale, input.locale),
          eq(translations.key, input.key),
        ),
      )
      .limit(1);

    if (existing[0]) {
      await this.db
        .update(translations)
        .set({ value: input.value, updatedBy: userId, updatedAt: new Date() })
        .where(and(eq(translations.id, existing[0].id), eq(translations.tenantId, tenantId)));
    } else {
      await this.db.insert(translations).values({
        tenantId,
        locale: input.locale,
        key: input.key,
        value: input.value,
        updatedBy: userId,
      });
    }

    await this.audit.write({
      action: 'UPSERT',
      resourceType: 'TRANSLATION',
      resourceId: `${input.locale}:${input.key}`,
      result: 'SUCCESS',
      tenantId,
      actorUserId: userId,
    });

    return { ok: true };
  }

  async setUserLocale(locale: string) {
    const principal = RequestContext.requirePrincipal();
    const locales = await this.getLocales();
    if (!locales.supportedLocales.includes(locale)) {
      throw new AppError(
        'VALIDATION_INVALID',
        'Locale is not supported for this tenant',
        400,
        undefined,
        MESSAGE_KEYS.VALIDATION_INVALID,
      );
    }
    await this.db
      .update(users)
      .set({ preferredLocale: locale, updatedAt: new Date() })
      .where(and(eq(users.id, principal.userId), eq(users.tenantId, principal.tenantId)));
    return this.getExperience();
  }

  localizeMessage(
    messageCode: MessageCode,
    catalog: TranslationCatalog,
    locale: string,
    tenantDefaultLocale: string,
    variables?: Record<string, string | number>,
  ): { messageCode: string; messageKey: string; message: string } {
    const messageKey = MESSAGE_KEYS[messageCode];
    const message = translate({
      key: messageKey,
      locale,
      catalog,
      tenantDefaultLocale,
      variables,
    });
    return { messageCode, messageKey, message };
  }

  async localizedSuccess<T>(messageCode: MessageCode, data: T) {
    const { context, catalog } = await this.resolveRuntime();
    const localized = this.localizeMessage(
      messageCode,
      catalog,
      context.locale,
      context.defaultLocale,
    );
    return {
      success: true as const,
      ...localized,
      data,
    };
  }

  formatters(context: ExperienceContext) {
    return {
      formatNumber: (value: number) => formatNumber(value, context.locale, context.numberFormat),
      formatCurrency: (value: number) => formatCurrency(value, context.locale, context.currency),
      formatDate: (value: Date | string) =>
        formatDate(value, context.locale, context.timezone, context.dateFormat),
      formatDateTime: (value: Date | string) =>
        formatDateTime(value, context.locale, context.timezone, context.dateFormat),
    };
  }

  async resolveRuntime(): Promise<{ context: ExperienceContext; catalog: TranslationCatalog }> {
    const store = RequestContext.tryGet();
    const principal = RequestContext.requirePrincipal();
    const { tenantId, userId } = principal;

    const [exp] = await this.db
      .select()
      .from(tenantExperience)
      .where(eq(tenantExperience.tenantId, tenantId))
      .limit(1);

    const localeRows = await this.db
      .select()
      .from(tenantLocales)
      .where(and(eq(tenantLocales.tenantId, tenantId), eq(tenantLocales.enabled, true)));

    const [user] = await this.db
      .select({
        preferredLocale: users.preferredLocale,
        preferredTimezone: users.preferredTimezone,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
      .limit(1);

    const supportedLocales =
      localeRows.length > 0 ? localeRows.map((r) => r.locale) : [exp?.defaultLocale ?? 'en-US'];

    let theme = DEFAULT_THEME;
    if (exp?.theme && Object.keys(exp.theme).length) {
      try {
        theme = validateTheme(exp.theme);
      } catch {
        theme = DEFAULT_THEME;
      }
    }

    const currency = (exp?.currency && Object.keys(exp.currency).length
      ? (exp.currency as unknown as CurrencyPresentation)
      : DEFAULT_CURRENCY_USD) as CurrencyPresentation;

    const context = buildExperienceContext({
      tenantId,
      userPreferredLocale: user?.preferredLocale,
      tenantDefaultLocale: exp?.defaultLocale ?? 'en-US',
      supportedLocales,
      timezone: user?.preferredTimezone || exp?.timezone || 'UTC',
      currency,
      numberFormat: (exp?.numberFormat as never) ?? undefined,
      dateFormat: (exp?.dateFormat as never) ?? undefined,
      theme,
      acceptLanguage: store?.acceptLanguage,
      allowAcceptLanguage: exp?.allowAcceptLanguage ?? false,
    });

    const rows = await this.db
      .select()
      .from(translations)
      .where(or(isNull(translations.tenantId), eq(translations.tenantId, tenantId)));

    const platform = buildCatalog(
      rows.filter((r) => r.tenantId === null).map((r) => ({ locale: r.locale, key: r.key, value: r.value })),
    );
    const tenant = buildCatalog(
      rows
        .filter((r) => r.tenantId === tenantId)
        .map((r) => ({ locale: r.locale, key: r.key, value: r.value })),
    );
    // Tenant overrides win over platform
    const catalog = mergeCatalogs(platform, tenant);

    return { context, catalog };
  }
}
