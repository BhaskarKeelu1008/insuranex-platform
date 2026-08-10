/**
 * Correlation ID helpers.
 *
 * correlationId — traces a business/request journey across API → workers → audit.
 * requestId — optional per-hop identifier (do not confuse with DB entity UUIDs).
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._:-]{8,128}$/;

export const CORRELATION_ID_HEADER = 'x-correlation-id';
export const REQUEST_ID_HEADER = 'x-request-id';
export const MAX_CORRELATION_ID_LENGTH = 128;

/** Sanitize inbound correlation IDs — reject oversized / unsafe values. */
export function sanitizeCorrelationId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > MAX_CORRELATION_ID_LENGTH) return null;
  if (UUID_RE.test(value) || SAFE_TOKEN_RE.test(value)) return value;
  return null;
}

export function sanitizeRequestId(raw: unknown): string | null {
  return sanitizeCorrelationId(raw);
}
