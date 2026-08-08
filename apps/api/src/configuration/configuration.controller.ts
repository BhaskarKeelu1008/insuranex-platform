import { Body, Controller, Get, Param, Patch, Post, Query, UsePipes } from '@nestjs/common';
import type { ConfigStatus } from '@insuranex/config-engine';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createConfigurationSchema,
  updateConfigurationDraftSchema,
  type CreateConfigurationDto,
  type UpdateConfigurationDraftDto,
} from './configuration.dto';
import { ConfigurationService } from './configuration.service';

@Controller('configuration')
export class ConfigurationController {
  constructor(private readonly configurationService: ConfigurationService) {}

  @Get()
  @RequirePermissions('CONFIGURATION:VIEW')
  list(@Query('componentType') componentType?: string, @Query('q') q?: string) {
    return this.configurationService.list({ componentType, q });
  }

  @Get(':id')
  @RequirePermissions('CONFIGURATION:VIEW')
  get(@Param('id') id: string) {
    return this.configurationService.getById(id);
  }

  @Post()
  @RequirePermissions('CONFIGURATION:CREATE')
  @UsePipes(new ZodValidationPipe(createConfigurationSchema))
  create(@Body() body: CreateConfigurationDto) {
    return this.configurationService.create(body);
  }

  @Patch(':id')
  @RequirePermissions('CONFIGURATION:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateConfigurationDraftSchema)) body: UpdateConfigurationDraftDto,
  ) {
    return this.configurationService.updateDraft(id, body);
  }

  @Get(':id/versions')
  @RequirePermissions('CONFIGURATION:VIEW')
  listVersions(@Param('id') id: string) {
    return this.configurationService.listVersions(id);
  }

  @Post(':id/versions')
  @RequirePermissions('CONFIGURATION:CREATE')
  createVersion(@Param('id') id: string) {
    return this.configurationService.createVersion(id);
  }

  @Post(':id/validate')
  @RequirePermissions('CONFIGURATION:VALIDATE')
  validate(@Param('id') id: string, @Body() body?: { versionId?: string }) {
    return this.configurationService.validate(id, body?.versionId);
  }

  @Post(':id/versions/:versionId/submit')
  @RequirePermissions('CONFIGURATION:SUBMIT')
  submit(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.configurationService.transition(id, versionId, 'UAT');
  }

  @Post(':id/versions/:versionId/approve')
  @RequirePermissions('CONFIGURATION:APPROVE')
  approve(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.configurationService.transition(id, versionId, 'APPROVED');
  }

  @Post(':id/publish')
  @RequirePermissions('CONFIGURATION:PUBLISH')
  publish(@Param('id') id: string, @Body() body: { versionId: string }) {
    return this.configurationService.publish(id, body.versionId);
  }

  @Post(':id/versions/:versionId/retire')
  @RequirePermissions('CONFIGURATION:RETIRE')
  retire(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.configurationService.transition(id, versionId, 'RETIRED' as ConfigStatus);
  }
}
