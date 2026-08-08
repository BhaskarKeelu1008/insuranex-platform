import { Body, Controller, Get, Param, Patch, Post, UsePipes } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createFieldSchema,
  updateFieldSchema,
  type CreateFieldDto,
  type UpdateFieldDto,
} from './configuration.dto';
import { FieldsService } from './fields.service';

@Controller('fields')
export class FieldsController {
  constructor(private readonly fieldsService: FieldsService) {}

  @Get()
  @RequirePermissions('FIELD:VIEW')
  list() {
    return this.fieldsService.list();
  }

  @Get(':id')
  @RequirePermissions('FIELD:VIEW')
  get(@Param('id') id: string) {
    return this.fieldsService.getById(id);
  }

  @Post()
  @RequirePermissions('FIELD:CREATE')
  @UsePipes(new ZodValidationPipe(createFieldSchema))
  create(@Body() body: CreateFieldDto) {
    return this.fieldsService.create(body);
  }

  @Patch(':id')
  @RequirePermissions('FIELD:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateFieldSchema)) body: UpdateFieldDto,
  ) {
    return this.fieldsService.update(id, body);
  }
}
