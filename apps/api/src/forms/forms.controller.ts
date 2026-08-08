import { Body, Controller, Get, Param, Patch, Post, Query, UsePipes } from '@nestjs/common';
import { z } from 'zod';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { FormsService } from './forms.service';

const createFormSchema = z.object({
  code: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  schema: z.unknown().optional(),
});

const updateFormSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  schema: z.unknown().optional(),
});

const validateFormSchema = z.object({
  values: z.record(z.string(), z.unknown()).optional(),
});

const transitionSchema = z.object({
  toStatus: z.enum(['DRAFT', 'VALIDATED', 'UAT', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RETIRED']),
});

@Controller('forms')
export class FormsController {
  constructor(private readonly forms: FormsService) {}

  @Get()
  @RequirePermissions('FORM:VIEW')
  list() {
    return this.forms.list();
  }

  @Get(':id')
  @RequirePermissions('FORM:VIEW')
  get(@Param('id') id: string) {
    return this.forms.getById(id);
  }

  @Get(':id/runtime')
  @RequirePermissions('FORM:VIEW')
  runtime(@Param('id') id: string, @Query('mode') mode?: 'draft' | 'published') {
    return this.forms.getRuntime(id, mode === 'draft' ? 'draft' : 'published');
  }

  @Post()
  @RequirePermissions('FORM:CREATE')
  @UsePipes(new ZodValidationPipe(createFormSchema))
  create(@Body() body: z.infer<typeof createFormSchema>) {
    return this.forms.create({
      ...body,
      schema: body.schema as never,
    });
  }

  @Patch(':id')
  @RequirePermissions('FORM:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateFormSchema)) body: z.infer<typeof updateFormSchema>,
  ) {
    return this.forms.updateDraft(id, {
      ...body,
      schema: body.schema as never,
    });
  }

  @Post(':id/validate')
  @RequirePermissions('FORM:VIEW')
  validate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(validateFormSchema)) body: z.infer<typeof validateFormSchema>,
  ) {
    return this.forms.validate(id, body.values);
  }

  @Post(':id/versions')
  @RequirePermissions('FORM:EDIT')
  createVersion(@Param('id') id: string) {
    return this.forms.createVersion(id);
  }

  @Get(':id/versions')
  @RequirePermissions('FORM:VIEW')
  listVersions(@Param('id') id: string) {
    return this.forms.listVersions(id);
  }

  @Post(':id/versions/:versionId/transition')
  @RequirePermissions('FORM:EDIT', 'FORM:VALIDATE', 'FORM:PUBLISH')
  transition(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(transitionSchema)) body: z.infer<typeof transitionSchema>,
  ) {
    return this.forms.transition(id, versionId, body.toStatus);
  }
}
