import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { QuotesModule } from '../quotes/quotes.module';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';

@Module({
  imports: [AuditModule, QuotesModule],
  controllers: [PoliciesController],
  providers: [PoliciesService],
  exports: [PoliciesService],
})
export class PoliciesModule {}
