import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { InsuranceModule } from '../insurance/insurance.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({
  imports: [AuditModule, InsuranceModule],
  controllers: [QuotesController],
  providers: [QuotesService],
  exports: [QuotesService],
})
export class QuotesModule {}
