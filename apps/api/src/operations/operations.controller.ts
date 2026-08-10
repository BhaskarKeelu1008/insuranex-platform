import { Controller, Get } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { OperationsService } from './operations.service';

@Controller('operations')
export class OperationsController {
  constructor(private readonly operations: OperationsService) {}

  @Get('status')
  @RequirePermissions('OUTBOX:VIEW')
  getPlatformStatus() {
    return this.operations.getPlatformStatus();
  }

  @Get('queues')
  @RequirePermissions('OUTBOX:VIEW')
  getTenantQueues() {
    return this.operations.getTenantQueueStatus();
  }
}
