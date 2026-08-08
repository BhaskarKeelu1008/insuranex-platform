import { Body, Controller, Get, Post, UsePipes } from '@nestjs/common';

import { Public } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { loginSchema, type LoginDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @UsePipes(new ZodValidationPipe(loginSchema))
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Get('me')
  me() {
    return this.authService.me();
  }

  @Post('logout')
  logout() {
    return this.authService.logout();
  }
}
