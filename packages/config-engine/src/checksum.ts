import { createHash } from 'node:crypto';

/** Deterministic checksum for version payloads (AI/human drafts must validate against this). */
export function checksumPayload(payload: unknown): string {
  const normalized = JSON.stringify(stableSerialize(payload));
  return createHash('sha256').update(normalized).digest('hex');
}

function stableSerialize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSerialize);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, stableSerialize(v)]),
    );
  }
  return value;
}
