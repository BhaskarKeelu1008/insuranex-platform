import { Controller, Get } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { PermissionsService } from './permissions.service';

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @RequirePermissions('PERMISSION:VIEW')
  list() {
    return this.permissionsService.list();
  }
}
