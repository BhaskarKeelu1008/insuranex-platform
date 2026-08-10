export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type StructuredLogFields = {
  level?: LogLevel;
  message?: string;
  timestamp?: string;
  service?: string;
  correlationId?: string;
  requestId?: string;
  tenantId?: string;
  userId?: string;
  actor?: string;
  module?: string;
  operation?: string;
  durationMs?: number;
  status?: 'success' | 'failure' | 'denied' | string;
  errorCode?: string;
  [key: string]: unknown;
};

const SENSITIVE_KEY =
  /password|passwd|secret|token|authorization|api[_-]?key|jwt|credential|connectionstring|private[_-]?key/i;

function redactValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(key)) return '[REDACTED]';
  if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
    return redactObject(value as Record<string, unknown>);
  }
  if (typeof value === 'string' && value.length > 2000) {
    return `${value.slice(0, 2000)}…[truncated]`;
  }
  return value;
}

export function redactObject(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = redactValue(key, value);
  }
  return out;
}

function levelEnabled(configured: LogLevel, level: LogLevel): boolean {
  const order: LogLevel[] = ['debug', 'info', 'warn', 'error'];
  return order.indexOf(level) >= order.indexOf(configured);
}

function resolveLevel(env: NodeJS.ProcessEnv = process.env): LogLevel {
  const raw = (env.LOG_LEVEL ?? 'info').toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') return raw;
  return 'info';
}

export type LoggerOptions = {
  service?: string;
  env?: NodeJS.ProcessEnv;
  sink?: (line: string) => void;
  defaults?: StructuredLogFields;
};

export class StructuredLogger {
  private readonly service: string;
  private readonly level: LogLevel;
  private readonly sink: (line: string) => void;
  private readonly defaults: StructuredLogFields;

  constructor(options: LoggerOptions = {}) {
    this.service = options.service ?? 'insuranex';
    this.level = resolveLevel(options.env);
    this.sink =
      options.sink ??
      ((line) => {
        console.log(line);
      });
    this.defaults = options.defaults ?? {};
  }

  child(defaults: StructuredLogFields): StructuredLogger {
    return new StructuredLogger({
      service: this.service,
      env: { LOG_LEVEL: this.level },
      sink: this.sink,
      defaults: { ...this.defaults, ...defaults },
    });
  }

  debug(message: string, fields?: StructuredLogFields): void {
    this.emit('debug', message, fields);
  }

  info(message: string, fields?: StructuredLogFields): void {
    this.emit('info', message, fields);
  }

  warn(message: string, fields?: StructuredLogFields): void {
    this.emit('warn', message, fields);
  }

  error(message: string, fields?: StructuredLogFields): void {
    this.emit('error', message, fields);
  }

  private emit(level: LogLevel, message: string, fields: StructuredLogFields = {}): void {
    if (!levelEnabled(this.level, level)) return;
    const payload = redactObject({
      level,
      message,
      timestamp: new Date().toISOString(),
      service: this.service,
      ...this.defaults,
      ...fields,
    });
    this.sink(JSON.stringify(payload));
  }
}

export function createLogger(options?: LoggerOptions): StructuredLogger {
  return new StructuredLogger(options);
}
