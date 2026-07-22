import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT 鉴权守卫：校验 Bearer access token。
 * 失败（缺失/过期/类型非 access）时抛出统一异常 { code: 'AUTH_UNAUTHORIZED' }。
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  handleRequest(err: any, user: any, _info: any, _context: ExecutionContext): any {
    if (err || !user) {
      throw err ?? new UnauthorizedException({ code: 'AUTH_UNAUTHORIZED', message: '未授权或登录已过期' });
    }
    return user;
  }
}
