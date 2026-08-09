/**
 * Redis-backed rate limiter with in-memory fallback when Redis is unavailable.
 * Never stores business/financial data — coordination only (Phase 15).
 *
 * Semantics:
 * - checkRateLimit: read-only; throws TOO_MANY_ATTEMPTS when over limit
 * - recordRateLimitFailure: increments failure counter
 * - clearRateLimit: clears after successful auth
 */
import { createClient, type RedisClientType } from 'redis';

type MemoryEntry = { count: number; resetAt: number };

const memoryStore = new Map<string, MemoryEntry>();

let redisClient: RedisClientType | null = null;
let redisConnecting: Promise<RedisClientType | null> | null = null;

async function getRedis(): Promise<RedisClientType | null> {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (redisClient?.isOpen) return redisClient;
  if (redisConnecting) return redisConnecting;

  redisConnecting = (async () => {
    try {
      const client = createClient({ url }) as RedisClientType;
      client.on('error', () => {
        /* connection errors handled by callers via fallback */
      });
      await client.connect();
      redisClient = client;
      return client;
    } catch {
      redisClient = null;
      return null;
    } finally {
      redisConnecting = null;
    }
  })();

  return redisConnecting;
}

export type RateLimitConfig = {
  maxAttempts: number;
  windowMs: number;
  prefix: string;
};

export function loadLoginRateLimitConfig(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  return {
    maxAttempts: Math.max(1, Number(env.LOGIN_RATE_LIMIT_MAX ?? 10) || 10),
    windowMs: Math.max(1000, Number(env.LOGIN_RATE_LIMIT_WINDOW_MS ?? 900_000) || 900_000),
    prefix: env.LOGIN_RATE_LIMIT_PREFIX ?? 'auth:login',
  };
}

export async function checkRateLimit(key: string, config: RateLimitConfig): Promise<void> {
  const fullKey = `${config.prefix}:${key}`;
  const redis = await getRedis();
  if (redis?.isOpen) {
    try {
      const raw = await redis.get(fullKey);
      const count = raw ? Number(raw) : 0;
      if (count >= config.maxAttempts) {
        const { AppError } = await import('@insuranex/shared');
        throw new AppError('TOO_MANY_ATTEMPTS', 'Too many login attempts. Try again later.', 429);
      }
      return;
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'TOO_MANY_ATTEMPTS') {
        throw err;
      }
    }
  }

  const now = Date.now();
  const entry = memoryStore.get(fullKey);
  if (entry && now <= entry.resetAt && entry.count >= config.maxAttempts) {
    const { AppError } = await import('@insuranex/shared');
    throw new AppError('TOO_MANY_ATTEMPTS', 'Too many login attempts. Try again later.', 429);
  }
  if (entry && now > entry.resetAt) {
    memoryStore.delete(fullKey);
  }
}

export async function recordRateLimitFailure(key: string, config: RateLimitConfig): Promise<void> {
  const fullKey = `${config.prefix}:${key}`;
  const redis = await getRedis();
  if (redis?.isOpen) {
    try {
      const count = await redis.incr(fullKey);
      if (count === 1) {
        await redis.pExpire(fullKey, config.windowMs);
      }
      return;
    } catch {
      /* fall through */
    }
  }

  const now = Date.now();
  const entry = memoryStore.get(fullKey);
  if (!entry || now > entry.resetAt) {
    memoryStore.set(fullKey, { count: 1, resetAt: now + config.windowMs });
    return;
  }
  entry.count += 1;
}

export async function clearRateLimit(key: string, config: RateLimitConfig): Promise<void> {
  const fullKey = `${config.prefix}:${key}`;
  const redis = await getRedis();
  if (redis?.isOpen) {
    try {
      await redis.del(fullKey);
    } catch {
      /* ignore */
    }
  }
  memoryStore.delete(fullKey);
}

/** Test helper — reset in-memory store. */
export function resetMemoryRateLimitStore(): void {
  memoryStore.clear();
}
