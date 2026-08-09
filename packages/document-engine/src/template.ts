/**
 * Safe mustache-like interpolation — NO JavaScript evaluation.
 * Only {{dotted.path}} from allowlisted context values.
 */
import { extractTemplateVariables, isAllowedVariableKey } from './variables';

const UNSAFE_HTML = /<\s*script\b|javascript:|on\w+\s*=|<\s*iframe\b|<\s*object\b|<\s*embed\b|<\s*link\b|<\s*meta\b/i;

export type DocumentContext = Record<string, unknown>;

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

export function assertSafeTemplateMarkup(html: string, label = 'template'): void {
  if (UNSAFE_HTML.test(html)) {
    throw new Error(`UNSAFE_TEMPLATE: ${label} contains disallowed constructs`);
  }
}

export function interpolateTemplate(html: string, context: DocumentContext): string {
  assertSafeTemplateMarkup(html);
  return html.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_full, key: string) => {
    if (!isAllowedVariableKey(key)) {
      return `[UNKNOWN:${key}]`;
    }
    const value = getByPath(context, key);
    if (value == null) return '';
    if (typeof value === 'object') return escapeHtml(JSON.stringify(value));
    return escapeHtml(String(value));
  });
}

export type TemplateValidationResult = {
  valid: boolean;
  errors: string[];
  warnings: string[];
  variables: string[];
};

export function validateTemplateContent(args: {
  bodyHtml: string;
  headerHtml?: string | null;
  footerHtml?: string | null;
  css?: string | null;
  documentTypeCode?: string;
}): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const combined = [args.bodyHtml, args.headerHtml ?? '', args.footerHtml ?? '', args.css ?? ''].join('\n');

  try {
    assertSafeTemplateMarkup(args.bodyHtml, 'body');
    if (args.headerHtml) assertSafeTemplateMarkup(args.headerHtml, 'header');
    if (args.footerHtml) assertSafeTemplateMarkup(args.footerHtml, 'footer');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  if (!args.bodyHtml.trim()) {
    errors.push('BODY_REQUIRED');
  }

  const variables = extractTemplateVariables(combined);
  for (const key of variables) {
    if (!isAllowedVariableKey(key)) {
      errors.push(`UNKNOWN_VARIABLE:${key}`);
    }
  }

  if (args.css && /expression\s*\(|@import|url\s*\(\s*['"]?\s*javascript:/i.test(args.css)) {
    errors.push('UNSAFE_CSS');
  }

  return { valid: errors.length === 0, errors, warnings, variables };
}
