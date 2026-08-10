import { createLogger } from '@insuranex/observability';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

import { RequestContext } from './request-context';

const logger = createLogger({ service: 'api' });

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = Date.now();
    const path = req.originalUrl ?? req.url;

    // Avoid noisy health probes in info logs
    const isHealth = path.startsWith('/health');

    return next.handle().pipe(
      tap({
        next: () => {
          if (isHealth) return;
          const ctx = RequestContext.tryGet();
          logger.info('request.completed', {
            module: 'http',
            operation: `${req.method} ${path.split('?')[0]}`,
            durationMs: Date.now() - started,
            status: 'success',
            correlationId: ctx?.correlationId,
            requestId: ctx?.requestId,
            tenantId: ctx?.principal?.tenantId,
            userId: ctx?.principal?.userId,
            httpStatus: res.statusCode,
          });
        },
        error: (err: unknown) => {
          const ctx = RequestContext.tryGet();
          const errorCode =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: string }).code ?? 'INTERNAL_ERROR')
              : 'INTERNAL_ERROR';
          logger.error('request.failed', {
            module: 'http',
            operation: `${req.method} ${path.split('?')[0]}`,
            durationMs: Date.now() - started,
            status: 'failure',
            correlationId: ctx?.correlationId,
            requestId: ctx?.requestId,
            tenantId: ctx?.principal?.tenantId,
            userId: ctx?.principal?.userId,
            errorCode,
          });
        },
      }),
    );
  }
}
