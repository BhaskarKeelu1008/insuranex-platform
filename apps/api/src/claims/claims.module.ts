import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { FinanceModule } from '../finance/finance.module';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [ClaimsController, SettlementsController],
  providers: [ClaimsService, SettlementsService],
  exports: [ClaimsService, SettlementsService],
})
export class ClaimsModule {}
