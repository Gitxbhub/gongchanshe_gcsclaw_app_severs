import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { SendCodeDto } from './dto/send-code.dto';
import { VerifyDto } from './dto/verify.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ThirdPartyLoginDto } from './dto/third-party-login.dto';
import { BindDto } from './dto/bind.dto';
import { UnbindDto } from './dto/unbind.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

/** 鉴权接口：/api/v1/auth/* */
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-code')
  sendCode(@Body() dto: SendCodeDto): Promise<{ codeSent: boolean }> {
    return this.authService.sendCode(dto);
  }

  @Post('verify')
  verify(@Body() dto: VerifyDto): Promise<unknown> {
    return this.authService.verify(dto);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto): Promise<unknown> {
    return this.authService.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  logout(): Promise<{ ok: true }> {
    return this.authService.logout();
  }

  // ---------------- 增量 R11：第三方登录 / 绑定 / 解绑 ----------------

  /** 第三方一键登录 / 注册：命中或新建 User，发同体系 JWT。 */
  @Post('third-party')
  thirdPartyLogin(@Body() dto: ThirdPartyLoginDto): Promise<unknown> {
    return this.authService.thirdPartyLogin(dto);
  }

  /** 当前用户已绑定的第三方账号列表（需登录）。 */
  @UseGuards(JwtAuthGuard)
  @Get('linked')
  listLinked(@Req() req: Request): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.authService.listLinked(userId);
  }

  /** 绑定第三方到当前用户（需登录）。 */
  @UseGuards(JwtAuthGuard)
  @Post('bind')
  bind(@Req() req: Request, @Body() dto: BindDto): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.authService.bind(userId, dto);
  }

  /** 解绑第三方（需登录）。 */
  @UseGuards(JwtAuthGuard)
  @Post('unbind')
  unbind(@Req() req: Request, @Body() dto: UnbindDto): Promise<unknown> {
    const userId = (req.user as { userId: string }).userId;
    return this.authService.unbind(userId, dto);
  }
}
