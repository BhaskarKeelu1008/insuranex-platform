import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { QuotesModule } from '../quotes/quotes.module';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';
import { PolicyTransactionsController } from './transactions.controller';
import { PolicyTransactionsService } from './transactions.service';

@Module({
  imports: [AuditModule, QuotesModule],
  controllers: [PoliciesController, PolicyTransactionsController],
  providers: [PoliciesService, PolicyTransactionsService],
  exports: [PoliciesService, PolicyTransactionsService],
})
export class PoliciesModule {}
