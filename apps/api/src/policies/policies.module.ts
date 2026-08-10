import { Module, forwardRef } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { CommissionModule } from '../commission/commission.module';
import { DocumentsModule } from '../documents/documents.module';
import { FinanceModule } from '../finance/finance.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { QuotesModule } from '../quotes/quotes.module';
import { ReinsuranceModule } from '../reinsurance/reinsurance.module';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';
import { PolicyTransactionsController } from './transactions.controller';
import { PolicyTransactionsService } from './transactions.service';

@Module({
  imports: [
    AuditModule,
    QuotesModule,
    forwardRef(() => ReinsuranceModule),
    FinanceModule,
    CommissionModule,
    DocumentsModule,
    forwardRef(() => NotificationsModule),
  ],
  controllers: [PoliciesController, PolicyTransactionsController],
  providers: [PoliciesService, PolicyTransactionsService],
  exports: [PoliciesService, PolicyTransactionsService],
})
export class PoliciesModule {}
