import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { Public, RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  acceptInvitationBodySchema,
  cloneConfigSchema,
  cloneOnboardingTemplateSchema,
  createInvitationSchema,
  createTenantSchema,
  importPackageSchema,
  skipStepSchema,
  updateTenantSchema,
  type AcceptInvitationBodyDto,
  type CloneConfigDto,
  type CloneOnboardingTemplateDto,
  type CreateInvitationDto,
  type CreateTenantDto,
  type ImportPackageDto,
  type SkipStepDto,
  type UpdateTenantDto,
} from './tenants.dto';
import { TenantsService } from './tenants.service';

@Controller()
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get('platform/tenants/dashboard')
  @RequirePermissions('TENANT:VIEW')
  platformDashboard() {
    return this.tenants.platformDashboard();
  }

  @Get('tenants')
  @RequirePermissions('TENANT:VIEW')
  listTenants(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
  ) {
    return this.tenants.listTenants({ page, pageSize, status });
  }

  @Post('tenants')
  @RequirePermissions('TENANT:CREATE')
  createTenant(@Body(new ZodValidationPipe(createTenantSchema)) body: CreateTenantDto) {
    return this.tenants.createTenant(body);
  }

  @Get('tenants/:id')
  @RequirePermissions('TENANT:VIEW')
  getTenant(@Param('id') id: string) {
    return this.tenants.getTenant(id);
  }

  @Patch('tenants/:id')
  @RequirePermissions('TENANT:EDIT')
  updateTenant(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTenantSchema)) body: UpdateTenantDto,
  ) {
    return this.tenants.updateTenant(id, body);
  }

  @Post('tenants/:id/activate')
  @RequirePermissions('TENANT:ACTIVATE')
  activateTenant(@Param('id') id: string) {
    return this.tenants.activateTenant(id);
  }

  @Post('tenants/:id/suspend')
  @RequirePermissions('TENANT:SUSPEND')
  suspendTenant(@Param('id') id: string) {
    return this.tenants.suspendTenant(id);
  }

  @Post('tenants/:id/deactivate')
  @RequirePermissions('TENANT:DEACTIVATE')
  deactivateTenant(@Param('id') id: string) {
    return this.tenants.deactivateTenant(id);
  }

  @Get('tenants/:id/onboarding')
  @RequirePermissions('ONBOARDING:VIEW')
  getOnboarding(@Param('id') id: string) {
    return this.tenants.getOnboarding(id);
  }

  @Post('tenants/:id/onboarding/start')
  @RequirePermissions('ONBOARDING:EDIT')
  startOnboarding(@Param('id') id: string, @Body() body?: { templateCode?: string }) {
    return this.tenants.startOnboarding(id, body?.templateCode ?? 'STANDARD_INSURANCE_TENANT');
  }

  @Get('tenants/:id/onboarding/steps')
  @RequirePermissions('ONBOARDING:VIEW')
  async getOnboardingSteps(@Param('id') id: string) {
    const data = await this.tenants.getOnboarding(id);
    return { items: data.steps };
  }

  @Post('tenants/:id/onboarding/steps/:stepCode/complete')
  @RequirePermissions('ONBOARDING:EDIT')
  completeStep(@Param('id') id: string, @Param('stepCode') stepCode: string) {
    return this.tenants.completeStep(id, stepCode);
  }

  @Post('tenants/:id/onboarding/steps/:stepCode/skip')
  @RequirePermissions('ONBOARDING:EDIT')
  skipStep(
    @Param('id') id: string,
    @Param('stepCode') stepCode: string,
    @Body(new ZodValidationPipe(skipStepSchema)) body: SkipStepDto,
  ) {
    return this.tenants.skipStep(id, stepCode, body);
  }

  @Post('tenants/:id/onboarding/complete')
  @RequirePermissions('ONBOARDING:COMPLETE')
  completeOnboarding(@Param('id') id: string) {
    return this.tenants.completeOnboarding(id);
  }

  @Get('tenants/:id/readiness')
  @RequirePermissions('TENANT:VIEW')
  getReadiness(@Param('id') id: string) {
    return this.tenants.getReadiness(id);
  }

  @Get('tenant-onboarding/templates')
  @RequirePermissions('TENANT_TEMPLATE:VIEW')
  listTemplates() {
    return this.tenants.listTemplates();
  }

  @Get('tenant-onboarding/templates/:id')
  @RequirePermissions('TENANT_TEMPLATE:VIEW')
  getTemplate(@Param('id') id: string) {
    return this.tenants.getTemplate(id);
  }

  @Post('tenant-onboarding/templates/:id/clone')
  @RequirePermissions('TENANT_TEMPLATE:CLONE')
  cloneTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cloneOnboardingTemplateSchema)) body: CloneOnboardingTemplateDto,
  ) {
    return this.tenants.cloneOnboardingTemplate(id, body);
  }

  @Post('tenants/:id/configuration/export')
  @RequirePermissions('TENANT_TEMPLATE:EXPORT')
  exportConfiguration(@Param('id') id: string) {
    return this.tenants.exportConfiguration(id);
  }

  @Post('tenants/:id/configuration/validate')
  @RequirePermissions('TENANT_TEMPLATE:IMPORT')
  validateImport(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(importPackageSchema)) body: ImportPackageDto,
  ) {
    return this.tenants.validateImport(id, body);
  }

  @Post('tenants/:id/configuration/import')
  @RequirePermissions('TENANT_TEMPLATE:IMPORT')
  importConfiguration(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(importPackageSchema)) body: ImportPackageDto,
  ) {
    return this.tenants.importConfiguration(id, body);
  }

  @Post('tenants/:id/configuration/clone')
  @RequirePermissions('TENANT_TEMPLATE:CLONE')
  cloneConfiguration(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cloneConfigSchema)) body: CloneConfigDto,
  ) {
    return this.tenants.cloneConfiguration(id, body);
  }

  @Post('tenants/:id/invitations')
  @RequirePermissions('USER:CREATE')
  createInvitation(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createInvitationSchema)) body: CreateInvitationDto,
  ) {
    return this.tenants.createInvitation(id, body);
  }

  @Get('tenants/:id/invitations')
  @RequirePermissions('USER:VIEW')
  listInvitations(@Param('id') id: string) {
    return this.tenants.listInvitations(id);
  }

  @Public()
  @Get('invitations/:token')
  previewInvitation(@Param('token') token: string) {
    return this.tenants.previewInvitation(token);
  }

  @Public()
  @Post('invitations/:token/accept')
  acceptInvitation(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(acceptInvitationBodySchema)) body: AcceptInvitationBodyDto,
  ) {
    return this.tenants.acceptInvitation({ ...body, token: body.token ?? token });
  }
}
