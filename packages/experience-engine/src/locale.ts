import { PLATFORM_DEFAULT_LOCALE, type LocaleResolutionInput } from './types';

function normalizeLocale(raw: string): string {
  return raw.trim().replace('_', '-');
}

function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(',')
    .map((part) => {
      const [tag, qPart] = part.trim().split(';');
      const q = qPart?.startsWith('q=') ? Number(qPart.slice(2)) : 1;
      return { tag: tag ? normalizeLocale(tag) : '', q: Number.isFinite(q) ? q : 0 };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q)
    .map((x) => x.tag);
}

function matchSupported(requested: string, supported: string[]): string | undefined {
  const exact = supported.find((s) => s.toLowerCase() === requested.toLowerCase());
  if (exact) return exact;
  const base = requested.split('-')[0]?.toLowerCase();
  if (!base) return undefined;
  return supported.find((s) => s.toLowerCase().startsWith(`${base}-`) || s.toLowerCase() === base);
}

/**
 * Deterministic locale resolution.
 *
 * Priority (when allowAcceptLanguage is false — recommended default):
 *   1. User preference (if supported)
 *   2. Tenant default locale (if supported)
 *   3. Platform default locale (if supported)
 *   4. First supported locale
 *
 * When allowAcceptLanguage is true, Accept-Language is consulted only after
 * user preference and before tenant default — never overrides auth/tenant config
 * for authorization; presentation only.
 *
 * Never returns a locale outside `supportedLocales` when that list is non-empty.
 */
export function resolveLocale(input: LocaleResolutionInput): string {
  const platformDefault = input.platformDefaultLocale ?? PLATFORM_DEFAULT_LOCALE;
  const supported = [...new Set(input.supportedLocales.map(normalizeLocale).filter(Boolean))];
  const tenantDefault = normalizeLocale(input.tenantDefaultLocale);

  const candidates: string[] = [];

  if (input.userPreferredLocale) {
    candidates.push(normalizeLocale(input.userPreferredLocale));
  }

  if (input.allowAcceptLanguage && input.acceptLanguage) {
    candidates.push(...parseAcceptLanguage(input.acceptLanguage));
  }

  candidates.push(tenantDefault, platformDefault);

  if (supported.length === 0) {
    return candidates[0] ?? platformDefault;
  }

  for (const candidate of candidates) {
    const matched = matchSupported(candidate, supported);
    if (matched) return matched;
  }

  if (matchSupported(tenantDefault, supported)) {
    return matchSupported(tenantDefault, supported)!;
  }

  return supported[0]!;
}

export function isLocaleSupported(locale: string, supportedLocales: string[]): boolean {
  return Boolean(matchSupported(normalizeLocale(locale), supportedLocales.map(normalizeLocale)));
}
