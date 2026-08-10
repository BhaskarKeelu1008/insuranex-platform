/** Locale resolution: requested → user preferred → tenant default → en-US. */

export const SUPPORTED_NOTIFICATION_LOCALES = ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'] as const;
export type NotificationLocale = (typeof SUPPORTED_NOTIFICATION_LOCALES)[number];

export function resolveNotificationLocale(args: {
  requested?: string | null;
  userPreferred?: string | null;
  tenantDefault?: string | null;
}): string {
  const candidates = [args.requested, args.userPreferred, args.tenantDefault, 'en-US'];
  for (const c of candidates) {
    if (!c) continue;
    const normalized = normalizeLocale(c);
    if (SUPPORTED_NOTIFICATION_LOCALES.includes(normalized as NotificationLocale)) {
      return normalized;
    }
    // language-only fallback within supported set
    const lang = normalized.split('-')[0];
    const match = SUPPORTED_NOTIFICATION_LOCALES.find((l) => l.startsWith(`${lang}-`));
    if (match) return match;
  }
  return 'en-US';
}

export function normalizeLocale(locale: string): string {
  const parts = locale.trim().replace('_', '-').split('-');
  if (parts.length === 1) return parts[0]!.toLowerCase();
  return `${parts[0]!.toLowerCase()}-${parts[1]!.toUpperCase()}`;
}

/** Pick best published locale version from available rows. */
export function pickLocaleVariant<T extends { locale: string }>(
  rows: T[],
  preferred: string,
): T | undefined {
  if (!rows.length) return undefined;
  const exact = rows.find((r) => r.locale === preferred);
  if (exact) return exact;
  const lang = preferred.split('-')[0];
  const langMatch = rows.find((r) => r.locale.startsWith(`${lang}-`));
  if (langMatch) return langMatch;
  return rows.find((r) => r.locale === 'en-US') ?? rows[0];
}
