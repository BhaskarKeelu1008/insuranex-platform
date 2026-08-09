import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  calculateCommissionSchema,
  createCommissionRuleSchema,
  type CalculateCommissionDto,
  type CreateCommissionRuleDto,
} from './commission.dto';
import { CommissionService } from './commission.service';

@Controller('commission')
export class CommissionController {
  constructor(private readonly commission: CommissionService) {}

  @Get('rules')
  @RequirePermissions('COMMISSION:VIEW')
  listRules() {
    return this.commission.listRules();
  }

  @Post('rules')
  @RequirePermissions('COMMISSION:CREATE')
  createRule(@Body(new ZodValidationPipe(createCommissionRuleSchema)) body: CreateCommissionRuleDto) {
    return this.commission.createRule(body);
  }

  @Post('rules/:id/publish')
  @RequirePermissions('COMMISSION:EDIT')
  publishRule(@Param('id') id: string) {
    return this.commission.publishRule(id);
  }

  @Get('transactions')
  @RequirePermissions('COMMISSION:VIEW')
  listTransactions(
    @Query('policyId') policyId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.commission.listTransactions(policyId, { page, pageSize });
  }

  @Post('calculate')
  @RequirePermissions('COMMISSION:CALCULATE')
  calculate(@Body(new ZodValidationPipe(calculateCommissionSchema)) body: CalculateCommissionDto) {
    return this.commission.calculate(body);
  }

  @Get('statements')
  @RequirePermissions('COMMISSION:REPORT_VIEW')
  listStatements() {
    return this.commission.listStatements();
  }

  @Post('statements')
  @RequirePermissions('COMMISSION:REPORT_VIEW')
  buildStatement(@Body() body: { producerId: string; periodCode: string }) {
    return this.commission.buildStatement(body.producerId, body.periodCode);
  }

  @Get('payables')
  @RequirePermissions('COMMISSION:VIEW')
  listPayables() {
    return this.commission.listPayables();
  }

  @Get('policies/:policyId')
  @RequirePermissions('COMMISSION:VIEW')
  policyCommission(@Param('policyId') policyId: string) {
    return this.commission.getPolicyCommission(policyId);
  }
}
