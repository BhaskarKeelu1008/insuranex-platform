import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createAppointmentSchema,
  createChannelSchema,
  createEligibilitySchema,
  createLicenseSchema,
  createProducerSchema,
  updateProducerSchema,
  type CreateAppointmentDto,
  type CreateChannelDto,
  type CreateEligibilityDto,
  type CreateLicenseDto,
  type CreateProducerDto,
  type UpdateProducerDto,
} from './distribution.dto';
import { DistributionService } from './distribution.service';

@Controller('distribution')
export class DistributionController {
  constructor(private readonly distribution: DistributionService) {}

  @Get('channels')
  @RequirePermissions('DISTRIBUTION:VIEW')
  listChannels() {
    return this.distribution.listChannels();
  }

  @Post('channels')
  @RequirePermissions('DISTRIBUTION:CREATE')
  createChannel(@Body(new ZodValidationPipe(createChannelSchema)) body: CreateChannelDto) {
    return this.distribution.createChannel(body);
  }

  @Get('producers')
  @RequirePermissions('DISTRIBUTION:VIEW')
  listProducers() {
    return this.distribution.listProducers();
  }

  @Post('producers')
  @RequirePermissions('DISTRIBUTION:CREATE')
  createProducer(@Body(new ZodValidationPipe(createProducerSchema)) body: CreateProducerDto) {
    return this.distribution.createProducer(body);
  }

  @Get('producers/:id')
  @RequirePermissions('DISTRIBUTION:VIEW')
  getProducer(@Param('id') id: string) {
    return this.distribution.getProducer(id);
  }

  @Patch('producers/:id')
  @RequirePermissions('DISTRIBUTION:EDIT')
  updateProducer(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateProducerSchema)) body: UpdateProducerDto,
  ) {
    return this.distribution.updateProducer(id, body);
  }

  @Get('producers/:id/appointments')
  @RequirePermissions('DISTRIBUTION:VIEW')
  listAppointments(@Param('id') id: string) {
    return this.distribution.listAppointments(id);
  }

  @Post('producers/:id/appointments')
  @RequirePermissions('DISTRIBUTION:CREATE')
  createAppointment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createAppointmentSchema)) body: CreateAppointmentDto,
  ) {
    return this.distribution.createAppointment(id, body);
  }

  @Get('producers/:id/licenses')
  @RequirePermissions('DISTRIBUTION:VIEW')
  listLicenses(@Param('id') id: string) {
    return this.distribution.listLicenses(id);
  }

  @Post('producers/:id/licenses')
  @RequirePermissions('DISTRIBUTION:CREATE')
  createLicense(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createLicenseSchema)) body: CreateLicenseDto,
  ) {
    return this.distribution.createLicense(id, body);
  }

  @Get('producers/:id/eligibility')
  @RequirePermissions('DISTRIBUTION:VIEW')
  listEligibility(@Param('id') id: string) {
    return this.distribution.listEligibility(id);
  }

  @Post('producers/:id/eligibility')
  @RequirePermissions('DISTRIBUTION:CREATE')
  createEligibility(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createEligibilitySchema)) body: CreateEligibilityDto,
  ) {
    return this.distribution.createEligibility(id, body);
  }
}
