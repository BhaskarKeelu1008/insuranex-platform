import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { MESSAGE_KEYS, type MessageCode } from '@insuranex/experience-engine';
import type { Response } from 'express';
import { AppError } from '@insuranex/shared';

import { RequestContext } from './request-context';

const CODE_TO_MESSAGE_CODE: Record<string, MessageCode> = {
  VALIDATION_REQUIRED: 'VALIDATION_REQUIRED',
  VALIDATION_INVALID: 'VALIDATION_INVALID',
  NOT_FOUND: 'RESOURCE_NOT_FOUND',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'DUPLICATE_RESOURCE',
  DUPLICATE_RESOURCE: 'DUPLICATE_RESOURCE',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  CONFIGURATION_IMMUTABLE: 'CONFIGURATION_IMMUTABLE',
  TENANT_ACCESS_DENIED: 'TENANT_ACCESS_DENIED',
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const correlationId = RequestContext.tryGet()?.correlationId;

    if (exception instanceof AppError) {
      const messageCode = CODE_TO_MESSAGE_CODE[exception.code] ?? exception.code;
      const messageKey =
        exception.messageKey ??
        (messageCode in MESSAGE_KEYS
          ? MESSAGE_KEYS[messageCode as MessageCode]
          : `error.${exception.code}`);
      response.status(exception.statusCode).json({
        success: false,
        code: exception.code,
        messageCode,
        messageKey,
        message: exception.message,
        details: exception.details,
        errors: Array.isArray(exception.details) ? exception.details : undefined,
        correlationId,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ?? exception.message);

      const messageCode =
        status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : HttpStatus[status] ?? 'HTTP_ERROR';

      response.status(status).json({
        success: false,
        code: messageCode,
        messageCode,
        messageKey:
          messageCode === 'UNAUTHORIZED'
            ? MESSAGE_KEYS.UNAUTHORIZED
            : messageCode === 'FORBIDDEN'
              ? MESSAGE_KEYS.FORBIDDEN
              : `error.${messageCode}`,
        message: Array.isArray(message) ? message.join(', ') : message,
        correlationId,
      });
      return;
    }

    this.logger.error('Unhandled error', exception instanceof Error ? exception.stack : exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      code: 'INTERNAL_ERROR',
      messageCode: 'INTERNAL_ERROR',
      messageKey: 'error.internal',
      message: 'An unexpected error occurred',
      correlationId,
    });
  }
}
