import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createDefinitionSchema,
  createDefinitionVersionSchema,
  createTemplateSchema,
  createTemplateVersionSchema,
  patchPreferencesSchema,
  previewTemplateSchema,
  publishEventSchema,
  updateDefinitionSchema,
  updateTemplateSchema,
  updateTemplateVersionSchema,
  type CreateDefinitionDto,
  type CreateDefinitionVersionDto,
  type CreateTemplateDto,
  type CreateTemplateVersionDto,
  type PatchPreferencesDto,
  type PreviewTemplateDto,
  type PublishEventDto,
  type UpdateDefinitionDto,
  type UpdateTemplateDto,
  type UpdateTemplateVersionDto,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  // Definitions
  @Get('notifications/definitions')
  @RequirePermissions('NOTIFICATION:VIEW')
  listDefinitions(@Query('eventCode') eventCode?: string) {
    return this.notifications.listDefinitions(eventCode);
  }

  @Post('notifications/definitions')
  @RequirePermissions('NOTIFICATION:CREATE')
  createDefinition(@Body(new ZodValidationPipe(createDefinitionSchema)) body: CreateDefinitionDto) {
    return this.notifications.createDefinition(body);
  }

  @Get('notifications/definitions/:id')
  @RequirePermissions('NOTIFICATION:VIEW')
  getDefinition(@Param('id') id: string) {
    return this.notifications.getDefinition(id);
  }

  @Patch('notifications/definitions/:id')
  @RequirePermissions('NOTIFICATION:EDIT')
  updateDefinition(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDefinitionSchema)) body: UpdateDefinitionDto,
  ) {
    return this.notifications.updateDefinition(id, body);
  }

  @Get('notifications/definitions/:id/versions')
  @RequirePermissions('NOTIFICATION:VIEW')
  async listDefinitionVersions(@Param('id') id: string) {
    const data = await this.notifications.getDefinition(id);
    return { items: data.versions };
  }

  @Post('notifications/definitions/:id/versions')
  @RequirePermissions('NOTIFICATION:EDIT')
  createDefinitionVersion(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createDefinitionVersionSchema)) body: CreateDefinitionVersionDto,
  ) {
    return this.notifications.createDefinitionVersion(id, body);
  }

  @Post('notifications/definitions/:id/versions/:versionId/validate')
  @RequirePermissions('NOTIFICATION:VALIDATE')
  validateDefinitionVersion(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.notifications.validateDefinitionVersion(id, versionId);
  }

  @Post('notifications/definitions/:id/versions/:versionId/publish')
  @RequirePermissions('NOTIFICATION:PUBLISH')
  publishDefinitionVersion(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.notifications.publishDefinitionVersion(id, versionId);
  }

  // Templates
  @Get('notification-templates')
  @RequirePermissions('NOTIFICATION:TEMPLATE_VIEW')
  listTemplates(@Query('channel') channel?: string) {
    return this.notifications.listTemplates(channel);
  }

  @Get('notification-variables')
  @RequirePermissions('NOTIFICATION:TEMPLATE_VIEW')
  listVariables() {
    return this.notifications.listVariables();
  }

  @Post('notification-templates')
  @RequirePermissions('NOTIFICATION:TEMPLATE_CREATE')
  createTemplate(@Body(new ZodValidationPipe(createTemplateSchema)) body: CreateTemplateDto) {
    return this.notifications.createTemplate(body);
  }

  @Get('notification-templates/:id')
  @RequirePermissions('NOTIFICATION:TEMPLATE_VIEW')
  getTemplate(@Param('id') id: string) {
    return this.notifications.getTemplate(id);
  }

  @Patch('notification-templates/:id')
  @RequirePermissions('NOTIFICATION:TEMPLATE_EDIT')
  updateTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTemplateSchema)) body: UpdateTemplateDto,
  ) {
    return this.notifications.updateTemplate(id, body);
  }

  @Post('notification-templates/:id/versions')
  @RequirePermissions('NOTIFICATION:TEMPLATE_EDIT')
  createTemplateVersion(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createTemplateVersionSchema)) body: CreateTemplateVersionDto,
  ) {
    return this.notifications.createTemplateVersion(id, body);
  }

  @Patch('notification-templates/:id/versions/:versionId')
  @RequirePermissions('NOTIFICATION:TEMPLATE_EDIT')
  updateTemplateVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(updateTemplateVersionSchema)) body: UpdateTemplateVersionDto,
  ) {
    return this.notifications.updateTemplateVersion(id, versionId, body);
  }

  @Post('notification-templates/:id/versions/:versionId/validate')
  @RequirePermissions('NOTIFICATION:VALIDATE')
  validateTemplateVersion(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.notifications.validateTemplateVersion(id, versionId);
  }

  @Post('notification-templates/:id/publish')
  @RequirePermissions('NOTIFICATION:PUBLISH')
  publishLatest(@Param('id') id: string, @Query('versionId') versionId: string) {
    return this.notifications.publishTemplateVersion(id, versionId);
  }

  @Post('notification-templates/:id/versions/:versionId/publish')
  @RequirePermissions('NOTIFICATION:PUBLISH')
  publishTemplateVersion(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.notifications.publishTemplateVersion(id, versionId);
  }

  @Post('notification-templates/:id/preview')
  @RequirePermissions('NOTIFICATION:TEMPLATE_VIEW')
  previewTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(previewTemplateSchema)) body: PreviewTemplateDto,
  ) {
    return this.notifications.previewTemplate(id, body);
  }

  // Deliveries / dashboard
  @Get('notification-deliveries')
  @RequirePermissions('NOTIFICATION:DELIVERY_VIEW')
  listDeliveries(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('channel') channel?: string,
    @Query('eventCode') eventCode?: string,
  ) {
    return this.notifications.listDeliveries({ page, pageSize, status, channel, eventCode });
  }

  @Get('notification-deliveries/:id')
  @RequirePermissions('NOTIFICATION:DELIVERY_VIEW')
  getDelivery(@Param('id') id: string) {
    return this.notifications.getDelivery(id);
  }

  @Post('notification-deliveries/:id/retry')
  @RequirePermissions('NOTIFICATION:RETRY')
  retryDelivery(@Param('id') id: string) {
    return this.notifications.retryDelivery(id);
  }

  @Get('notifications/dashboard')
  @RequirePermissions('NOTIFICATION:DELIVERY_VIEW')
  dashboard() {
    return this.notifications.dashboard();
  }

  @Post('notifications/publish')
  @RequirePermissions('NOTIFICATION:SEND')
  publish(@Body(new ZodValidationPipe(publishEventSchema)) body: PublishEventDto) {
    return this.notifications.publishEvent(body);
  }

  // In-app center
  @Get('me/notifications')
  listMine(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('unread') unread?: string,
  ) {
    return this.notifications.listMyNotifications({ page, pageSize, unread });
  }

  @Post('me/notifications/:id/read')
  markRead(@Param('id') id: string) {
    return this.notifications.markRead(id);
  }

  @Post('me/notifications/read-all')
  markAllRead() {
    return this.notifications.markAllRead();
  }

  @Get('me/notification-preferences')
  @RequirePermissions('NOTIFICATION:PREFERENCE_MANAGE')
  getPreferences() {
    return this.notifications.getMyPreferences();
  }

  @Patch('me/notification-preferences')
  @RequirePermissions('NOTIFICATION:PREFERENCE_MANAGE')
  patchPreferences(@Body(new ZodValidationPipe(patchPreferencesSchema)) body: PatchPreferencesDto) {
    return this.notifications.patchMyPreferences(body);
  }
}
