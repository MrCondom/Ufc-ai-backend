import {
  Body,
  Controller,
  Post,
  BadRequestException,
} from '@nestjs/common';
import { AdminAuthService } from './admin-auth.service';

@Controller('admin')
export class AdminAuthController {
  constructor(private readonly adminAuth: AdminAuthService) {}

  @Post('login')
  login(@Body('password') password: string) {
    if (typeof password !== 'string' || !password.trim()) {
      throw new BadRequestException('Admin password is required.');
    }

    return this.adminAuth.login(password);
  }
}