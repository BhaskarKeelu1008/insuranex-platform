import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { FinanceModule } from '../finance/finance.module';
import { CommissionController } from './commission.controller';
import { CommissionService } from './commission.service';

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [CommissionController],
  providers: [CommissionService],
  exports: [CommissionService],
})
export class CommissionModule {}
