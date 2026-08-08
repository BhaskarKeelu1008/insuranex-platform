import { Module } from '@nestjs/common';

import { ConfigurationController } from './configuration.controller';
import { ConfigurationService } from './configuration.service';
import { FieldsController } from './fields.controller';
import { FieldsService } from './fields.service';

@Module({
  controllers: [ConfigurationController, FieldsController],
  providers: [ConfigurationService, FieldsService],
  exports: [ConfigurationService, FieldsService],
})
export class ConfigurationModule {}
