import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { ExperienceModule } from '../experience/experience.module';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';

@Module({
  imports: [AuditModule, ExperienceModule],
  controllers: [FormsController],
  providers: [FormsService],
})
export class FormsModule {}
