import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { FinanceModule } from '../finance/finance.module';
import { PolicyReinsuranceController, ReinsuranceController } from './reinsurance.controller';
import { ReinsuranceService } from './reinsurance.service';

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [ReinsuranceController, PolicyReinsuranceController],
  providers: [ReinsuranceService],
  exports: [ReinsuranceService],
})
export class ReinsuranceModule {}
