import { Body, Controller, Get, Param, Patch, Post, Put, UsePipes } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  createRoleSchema,
  setRolePermissionsSchema,
  updateRoleSchema,
  type CreateRoleDto,
  type SetRolePermissionsDto,
  type UpdateRoleDto,
} from './roles.dto';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('ROLE:VIEW')
  list() {
    return this.rolesService.list();
  }

  @Get(':id')
  @RequirePermissions('ROLE:VIEW')
  get(@Param('id') id: string) {
    return this.rolesService.getById(id);
  }

  @Post()
  @RequirePermissions('ROLE:CREATE')
  @UsePipes(new ZodValidationPipe(createRoleSchema))
  create(@Body() body: CreateRoleDto) {
    return this.rolesService.create(body);
  }

  @Patch(':id')
  @RequirePermissions('ROLE:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRoleDto,
  ) {
    return this.rolesService.update(id, body);
  }

  @Get(':id/permissions')
  @RequirePermissions('ROLE:VIEW')
  getPermissions(@Param('id') id: string) {
    return this.rolesService.getPermissions(id);
  }

  @Put(':id/permissions')
  @RequirePermissions('ROLE:EDIT')
  setPermissions(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(setRolePermissionsSchema)) body: SetRolePermissionsDto,
  ) {
    return this.rolesService.setPermissions(id, body);
  }
}
