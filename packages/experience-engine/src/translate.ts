import { PLATFORM_DEFAULT_LOCALE, type TranslateOptions, type TranslationCatalog } from './types';

function interpolate(template: string, variables?: Record<string, string | number>): string {
  if (!variables) return template;
  return template.replace(/\{\{(\w+)\}\}|\{(\w+)\}/g, (_, a: string, b: string) => {
    const key = a ?? b;
    const value = variables[key];
    return value === undefined || value === null ? `{${key}}` : String(value);
  });
}

function lookup(catalog: TranslationCatalog, locale: string, key: string): string | undefined {
  const byLocale = catalog[locale];
  if (byLocale?.[key]) return byLocale[key];
  const lower = locale.toLowerCase();
  for (const [loc, map] of Object.entries(catalog)) {
    if (loc.toLowerCase() === lower && map[key]) return map[key];
  }
  return undefined;
}

/**
 * Translation fallback:
 *   Requested locale → tenant default → platform default → stable key
 * Never returns an empty string.
 */
export function translate(options: TranslateOptions): string {
  const platformDefault = options.platformDefaultLocale ?? PLATFORM_DEFAULT_LOCALE;
  const locales = [options.locale, options.tenantDefaultLocale, platformDefault];

  for (const locale of locales) {
    const found = lookup(options.catalog, locale, options.key);
    if (found && found.trim().length > 0) {
      return interpolate(found, options.variables);
    }
  }

  return options.key;
}

export function buildCatalog(
  rows: Array<{ locale: string; key: string; value: string }>,
): TranslationCatalog {
  const catalog: TranslationCatalog = {};
  for (const row of rows) {
    if (!catalog[row.locale]) catalog[row.locale] = {};
    catalog[row.locale]![row.key] = row.value;
  }
  return catalog;
}

export function mergeCatalogs(...catalogs: TranslationCatalog[]): TranslationCatalog {
  const out: TranslationCatalog = {};
  for (const catalog of catalogs) {
    for (const [locale, map] of Object.entries(catalog)) {
      if (!out[locale]) out[locale] = {};
      Object.assign(out[locale]!, map);
    }
  }
  return out;
}
