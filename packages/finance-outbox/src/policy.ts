export const OUTBOX_PROCESSING_STATUSES = [
  'PENDING',
  'PROCESSING',
  'PROCESSED',
  'RETRY',
  'DEAD',
] as const;

export type OutboxProcessingStatus = (typeof OUTBOX_PROCESSING_STATUSES)[number];

export type ErrorClass = 'RETRYABLE' | 'NON_RETRYABLE';

export type OutboxRetryConfig = {
  maxAttempts: number;
  /** Backoff delays in milliseconds, indexed by attempt after failure (0-based). */
  backoffMs: number[];
  /** Stale PROCESSING rows older than this are reclaimable. */
  processingTimeoutMs: number;
  pollBatchSize: number;
  pollIntervalMs: number;
};

const DEFAULT_BACKOFF_MS = [
  5_000,
  15_000,
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
];

export function loadOutboxRetryConfig(env: NodeJS.ProcessEnv = process.env): OutboxRetryConfig {
  const maxAttempts = Math.max(1, Number(env.FINANCE_OUTBOX_MAX_ATTEMPTS ?? 8) || 8);
  const pollBatchSize = Math.max(1, Number(env.FINANCE_OUTBOX_BATCH_SIZE ?? 10) || 10);
  const pollIntervalMs = Math.max(500, Number(env.FINANCE_OUTBOX_POLL_MS ?? 2000) || 2000);
  const processingTimeoutMs = Math.max(
    10_000,
    Number(env.FINANCE_OUTBOX_PROCESSING_TIMEOUT_MS ?? 120_000) || 120_000,
  );
  let backoffMs = DEFAULT_BACKOFF_MS;
  if (env.FINANCE_OUTBOX_BACKOFF_MS) {
    const parsed = env.FINANCE_OUTBOX_BACKOFF_MS.split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (parsed.length) backoffMs = parsed;
  }
  return { maxAttempts, backoffMs, processingTimeoutMs, pollBatchSize, pollIntervalMs };
}

export function nextBackoffMs(config: OutboxRetryConfig, attemptCountAfterFailure: number): number {
  const idx = Math.max(0, attemptCountAfterFailure - 1);
  if (idx < config.backoffMs.length) return config.backoffMs[idx]!;
  return config.backoffMs[config.backoffMs.length - 1] ?? 60_000;
}

/** Permanent accounting / validation failures must not spin forever. */
const NON_RETRYABLE_CODES = new Set([
  'ACCOUNTING_RULE_NOT_FOUND',
  'ACCOUNTING_PERIOD_CLOSED',
  'VALIDATION_INVALID',
  'NOT_FOUND',
  'JOURNAL_UNBALANCED',
  'ACCOUNT_NOT_FOUND',
]);

export function classifyOutboxError(err: unknown): { code: string; message: string; class: ErrorClass } {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string') {
    const code = (err as { code: string }).code;
    const message =
      'message' in err && typeof (err as { message: unknown }).message === 'string'
        ? (err as { message: string }).message
        : code;
    return {
      code,
      message,
      class: NON_RETRYABLE_CODES.has(code) ? 'NON_RETRYABLE' : 'RETRYABLE',
    };
  }
  if (err instanceof Error) {
    const code = err.message.split(':')[0]?.trim() || 'ACCOUNTING_FAILED';
    return {
      code,
      message: err.message,
      class: NON_RETRYABLE_CODES.has(code) ? 'NON_RETRYABLE' : 'RETRYABLE',
    };
  }
  return { code: 'ACCOUNTING_FAILED', message: 'Accounting failed', class: 'RETRYABLE' };
}

export function assertOutboxTransition(
  from: OutboxProcessingStatus | string,
  to: OutboxProcessingStatus,
): void {
  const allowed: Record<string, OutboxProcessingStatus[]> = {
    PENDING: ['PROCESSING'],
    RETRY: ['PROCESSING'],
    PROCESSING: ['PROCESSED', 'RETRY', 'DEAD'],
    DEAD: ['PENDING'],
    PROCESSED: [],
  };
  const next = allowed[from] ?? [];
  if (!next.includes(to)) {
    throw new Error(`INVALID_OUTBOX_TRANSITION:${from}->${to}`);
  }
}
