import { Controller, Get, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions('AUDIT:VIEW')
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('actor') actor?: string,
    @Query('resource') resource?: string,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('correlationId') correlationId?: string,
  ) {
    return this.audit.list({
      page,
      pageSize,
      actor,
      resource,
      action,
      from,
      to,
      correlationId,
    });
  }
}
