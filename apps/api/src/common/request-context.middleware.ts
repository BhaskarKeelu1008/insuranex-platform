import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

import { RequestContext } from '../common/request-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const correlationId =
      (typeof req.headers['x-correlation-id'] === 'string'
        ? req.headers['x-correlation-id']
        : undefined) ?? randomUUID();

    res.setHeader('x-correlation-id', correlationId);

    const acceptLanguage =
      typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : undefined;

    RequestContext.run(
      {
        correlationId,
        ipAddress: req.ip,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        acceptLanguage,
      },
      () => next(),
    );
  }
}
