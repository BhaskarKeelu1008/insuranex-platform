/**
 * Safe mustache-like interpolation — NO JavaScript / SQL evaluation.
 */
import {
  extractNotificationVariables,
  isAllowedNotificationVariable,
} from './variables';

const UNSAFE_HTML =
  /<\s*script\b|javascript:|data:text\/html|on\w+\s*=|<\s*iframe\b|<\s*object\b|<\s*embed\b|<\s*link\b|<\s*meta\b/i;
const UNSAFE_HREF = /href\s*=\s*["']?\s*(javascript:|data:)/i;

export type NotificationContext = Record<string, unknown>;

export function getByPath(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function assertSafeNotificationMarkup(html: string, label = 'template'): void {
  if (UNSAFE_HTML.test(html) || UNSAFE_HREF.test(html)) {
    throw new Error(`NOTIFICATION_UNSAFE_TEMPLATE: ${label} contains disallowed constructs`);
  }
}

export function interpolateNotificationTemplate(
  text: string,
  context: NotificationContext,
  opts?: { html?: boolean },
): string {
  if (opts?.html !== false && /</.test(text)) {
    assertSafeNotificationMarkup(text);
  }
  return text.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_full, key: string) => {
    if (!isAllowedNotificationVariable(key)) {
      return `[UNKNOWN:${key}]`;
    }
    const value = getByPath(context, key);
    if (value == null) return '';
    if (typeof value === 'object') {
      const raw = JSON.stringify(value);
      return opts?.html === false ? raw : escapeHtml(raw);
    }
    const raw = String(value);
    return opts?.html === false ? raw : escapeHtml(raw);
  });
}

export type NotificationTemplateValidation = {
  valid: boolean;
  errors: string[];
  warnings: string[];
  variables: string[];
};

export function validateNotificationTemplateContent(args: {
  channel: string;
  subject?: string | null;
  bodyText?: string | null;
  bodyHtml?: string | null;
  title?: string | null;
}): NotificationTemplateValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const combined = [args.subject, args.bodyText, args.bodyHtml, args.title]
    .filter(Boolean)
    .join('\n');

  if (args.channel === 'EMAIL') {
    if (!args.subject?.trim()) errors.push('SUBJECT_REQUIRED');
    if (!args.bodyHtml?.trim() && !args.bodyText?.trim()) errors.push('BODY_REQUIRED');
  }
  if (args.channel === 'IN_APP') {
    if (!args.title?.trim()) errors.push('TITLE_REQUIRED');
    if (!args.bodyText?.trim()) errors.push('BODY_REQUIRED');
  }
  if (args.channel === 'SMS' || args.channel === 'WHATSAPP' || args.channel === 'PUSH') {
    if (!args.bodyText?.trim()) errors.push('BODY_REQUIRED');
  }

  try {
    if (args.bodyHtml) assertSafeNotificationMarkup(args.bodyHtml, 'bodyHtml');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  const variables = extractNotificationVariables(combined);
  for (const key of variables) {
    if (!isAllowedNotificationVariable(key)) {
      errors.push(`NOTIFICATION_VARIABLE_NOT_ALLOWED:${key}`);
    }
  }

  if (!combined.trim()) {
    errors.push('EMPTY_CONTENT');
  }

  return { valid: errors.length === 0, errors, warnings, variables };
}

/** Professional branded email shell — one design for all domains. */
export function renderBrandedEmailHtml(args: {
  title: string;
  bodyHtml: string;
  brand: {
    companyName?: string;
    logoUrl?: string;
    primaryColor?: string;
    footer?: string;
    supportContact?: string;
    legalText?: string;
  };
  ctaLabel?: string;
  /** Safe internal path hint only — never arbitrary external JS URLs. */
  ctaHref?: string;
}): string {
  const color = args.brand.primaryColor || '#0f766e';
  const company = escapeHtml(args.brand.companyName || 'InsuraNex');
  const title = escapeHtml(args.title);
  assertSafeNotificationMarkup(args.bodyHtml, 'emailBody');
  const cta =
    args.ctaLabel && args.ctaHref && /^\/[a-zA-Z0-9/_-]*$/.test(args.ctaHref)
      ? `<p style="margin:24px 0"><a href="${escapeHtml(args.ctaHref)}" style="background:${escapeHtml(color)};color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(args.ctaLabel)}</a></p>`
      : '';
  const logo = args.brand.logoUrl
    ? `<img src="${escapeHtml(args.brand.logoUrl)}" alt="${company}" style="max-height:48px;max-width:220px" />`
    : `<div style="font-size:20px;font-weight:700;color:${escapeHtml(color)}">${company}</div>`;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/></head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="600" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb">
        <tr><td style="padding:20px 28px;border-bottom:3px solid ${escapeHtml(color)}">${logo}</td></tr>
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${title}</h1>
          <div style="font-size:15px;line-height:1.6">${args.bodyHtml}</div>
          ${cta}
        </td></tr>
        <tr><td style="padding:20px 28px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280">
          ${args.brand.supportContact ? `<div>${escapeHtml(args.brand.supportContact)}</div>` : ''}
          ${args.brand.footer ? `<div style="margin-top:8px">${escapeHtml(args.brand.footer)}</div>` : ''}
          ${args.brand.legalText ? `<div style="margin-top:8px">${escapeHtml(args.brand.legalText)}</div>` : ''}
          <div style="margin-top:8px">${company}</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
