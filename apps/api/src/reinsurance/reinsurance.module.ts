import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { PolicyReinsuranceController, ReinsuranceController } from './reinsurance.controller';
import { ReinsuranceService } from './reinsurance.service';

@Module({
  imports: [AuditModule],
  controllers: [ReinsuranceController, PolicyReinsuranceController],
  providers: [ReinsuranceService],
  exports: [ReinsuranceService],
})
export class ReinsuranceModule {}
