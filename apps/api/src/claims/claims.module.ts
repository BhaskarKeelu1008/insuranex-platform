import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';

@Module({
  imports: [AuditModule],
  controllers: [ClaimsController, SettlementsController],
  providers: [ClaimsService, SettlementsService],
  exports: [ClaimsService, SettlementsService],
})
export class ClaimsModule {}
