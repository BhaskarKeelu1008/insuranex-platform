import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createBrokerSchema,
  createProgramSchema,
  createReinsurerSchema,
  createTreatySchema,
  updateTreatyVersionSchema,
  type CreateBrokerDto,
  type CreateProgramDto,
  type CreateReinsurerDto,
  type CreateTreatyDto,
  type UpdateTreatyVersionDto,
} from './reinsurance.dto';
import { ReinsuranceService } from './reinsurance.service';

@Controller('reinsurance')
export class ReinsuranceController {
  constructor(private readonly reinsurance: ReinsuranceService) {}

  @Get('programs')
  @RequirePermissions('REINSURANCE:VIEW')
  listPrograms() {
    return this.reinsurance.listPrograms();
  }

  @Post('programs')
  @RequirePermissions('REINSURANCE:CREATE')
  createProgram(@Body(new ZodValidationPipe(createProgramSchema)) body: CreateProgramDto) {
    return this.reinsurance.createProgram(body);
  }

  @Get('reinsurers')
  @RequirePermissions('REINSURANCE:VIEW')
  listReinsurers() {
    return this.reinsurance.listReinsurers();
  }

  @Post('reinsurers')
  @RequirePermissions('REINSURANCE:CREATE')
  createReinsurer(@Body(new ZodValidationPipe(createReinsurerSchema)) body: CreateReinsurerDto) {
    return this.reinsurance.createReinsurer(body);
  }

  @Get('brokers')
  @RequirePermissions('REINSURANCE:VIEW')
  listBrokers() {
    return this.reinsurance.listBrokers();
  }

  @Post('brokers')
  @RequirePermissions('REINSURANCE:CREATE')
  createBroker(@Body(new ZodValidationPipe(createBrokerSchema)) body: CreateBrokerDto) {
    return this.reinsurance.createBroker(body);
  }

  @Get('treaties')
  @RequirePermissions('REINSURANCE:VIEW')
  listTreaties() {
    return this.reinsurance.listTreaties();
  }

  @Post('treaties')
  @RequirePermissions('REINSURANCE:CREATE')
  createTreaty(@Body(new ZodValidationPipe(createTreatySchema)) body: CreateTreatyDto) {
    return this.reinsurance.createTreaty(body);
  }

  @Get('treaties/:id')
  @RequirePermissions('REINSURANCE:VIEW')
  getTreaty(@Param('id') id: string) {
    return this.reinsurance.getTreaty(id);
  }

  @Patch('treaties/:id/versions/:versionId')
  @RequirePermissions('REINSURANCE:EDIT')
  updateVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(updateTreatyVersionSchema)) body: UpdateTreatyVersionDto,
  ) {
    return this.reinsurance.updateTreatyVersion(id, versionId, body);
  }

  @Post('treaties/:id/versions/:versionId/validate')
  @RequirePermissions('REINSURANCE:VALIDATE')
  validate(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.reinsurance.transitionTreatyVersion(id, versionId, 'VALIDATED');
  }

  @Post('treaties/:id/versions/:versionId/submit')
  @RequirePermissions('REINSURANCE:SUBMIT')
  submit(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.reinsurance.transitionTreatyVersion(id, versionId, 'UAT');
  }

  @Post('treaties/:id/versions/:versionId/approve')
  @RequirePermissions('REINSURANCE:APPROVE')
  approve(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.reinsurance.transitionTreatyVersion(id, versionId, 'APPROVED');
  }

  @Post('treaties/:id/versions/:versionId/publish')
  @RequirePermissions('REINSURANCE:PUBLISH')
  publish(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.reinsurance.transitionTreatyVersion(id, versionId, 'PUBLISHED');
  }
}

@Controller('policies/:policyId/reinsurance')
export class PolicyReinsuranceController {
  constructor(private readonly reinsurance: ReinsuranceService) {}

  @Get()
  @RequirePermissions('REINSURANCE:VIEW_ALLOCATION')
  list(@Param('policyId') policyId: string) {
    return this.reinsurance.listPolicyAllocations(policyId);
  }

  @Get('allocations/:allocationId')
  @RequirePermissions('REINSURANCE:VIEW_ALLOCATION')
  get(@Param('policyId') policyId: string, @Param('allocationId') allocationId: string) {
    return this.reinsurance.getAllocation(policyId, allocationId);
  }

  @Post('calculate')
  @RequirePermissions('REINSURANCE:ALLOCATE')
  calculate(@Param('policyId') policyId: string) {
    return this.reinsurance.calculateForPolicy(policyId, { persist: true });
  }

  @Post('preview')
  @RequirePermissions('REINSURANCE:ALLOCATE')
  preview(@Param('policyId') policyId: string) {
    return this.reinsurance.calculateForPolicy(policyId, { persist: false });
  }
}
