import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';

import { Public } from '../common/auth.decorators';
import { HealthService, type HealthResponse, type ReadinessResponse } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  getHealth(): HealthResponse {
    return this.healthService.getHealth();
  }

  @Public()
  @Get('live')
  getLiveness(): HealthResponse {
    return this.healthService.getLiveness();
  }

  @Public()
  @Get('ready')
  async getReadiness(@Res({ passthrough: true }) res: Response): Promise<ReadinessResponse> {
    const result = await this.healthService.getReadiness();
    if (result.status !== 'ok') {
      res.status(503);
    }
    return result;
  }
}
