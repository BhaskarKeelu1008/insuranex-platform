import {
  CORRELATION_ID_HEADER,
  REQUEST_ID_HEADER,
  sanitizeCorrelationId,
  sanitizeRequestId,
} from '@insuranex/observability';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

import { RequestContext } from '../common/request-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const inboundCorrelation =
      typeof req.headers[CORRELATION_ID_HEADER] === 'string'
        ? req.headers[CORRELATION_ID_HEADER]
        : undefined;
    const correlationId = sanitizeCorrelationId(inboundCorrelation) ?? randomUUID();

    const inboundRequestId =
      typeof req.headers[REQUEST_ID_HEADER] === 'string' ? req.headers[REQUEST_ID_HEADER] : undefined;
    const requestId = sanitizeRequestId(inboundRequestId) ?? randomUUID();

    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const acceptLanguage =
      typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : undefined;

    RequestContext.run(
      {
        correlationId,
        requestId,
        ipAddress: req.ip,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        acceptLanguage,
      },
      () => next(),
    );
  }
}
