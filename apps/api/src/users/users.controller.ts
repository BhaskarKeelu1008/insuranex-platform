import { Body, Controller, Get, Param, Patch, Post, UsePipes } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { createUserSchema, updateUserSchema, type CreateUserDto, type UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('USER:VIEW')
  list() {
    return this.usersService.list();
  }

  @Get(':id')
  @RequirePermissions('USER:VIEW')
  get(@Param('id') id: string) {
    return this.usersService.getById(id);
  }

  @Post()
  @RequirePermissions('USER:CREATE')
  @UsePipes(new ZodValidationPipe(createUserSchema))
  create(@Body() body: CreateUserDto) {
    return this.usersService.create(body);
  }

  @Patch(':id')
  @RequirePermissions('USER:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserDto,
  ) {
    return this.usersService.update(id, body);
  }

  @Post(':id/suspend')
  @RequirePermissions('USER:DELETE')
  suspend(@Param('id') id: string) {
    return this.usersService.suspend(id);
  }

  @Post(':id/activate')
  @RequirePermissions('USER:EDIT')
  activate(@Param('id') id: string) {
    return this.usersService.activate(id);
  }
}
