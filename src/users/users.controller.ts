import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { UsersService } from './users.service';

/** 顶层用户相关只读接口：/api/v1/me、/api/v1/models（均需登录）。 */
@Controller('v1')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async me(@Req() req: Request): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    const user = await this.usersService.findById(userId);
    return user;
  }

  @Get('models')
  async models(): Promise<unknown> {
    return this.usersService.listModelProviders();
  }
}
