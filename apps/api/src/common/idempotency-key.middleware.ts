import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/**
 * Phase 15 — map Idempotency-Key HTTP header onto body.idempotencyKey for mutation APIs.
 * Does not override an explicit body value. Harmless GETs are skipped.
 */
@Injectable()
export class IdempotencyKeyMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const header = req.header('Idempotency-Key') ?? req.header('idempotency-key');
    if (!header?.trim()) {
      next();
      return;
    }

    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      const body = req.body as Record<string, unknown>;
      if (body.idempotencyKey == null || body.idempotencyKey === '') {
        body.idempotencyKey = header.trim();
      }
    }

    next();
  }
}
