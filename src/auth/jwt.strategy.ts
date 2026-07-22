import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

export interface JwtPayload {
  sub: string;
  type: 'access' | 'refresh';
}

/**
 * JWT 策略：校验 access token 并把 userId 注入 request.user。
 * refresh token 不走此策略（在 AuthService 内手动 verify）。
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET') as string,
    });
  }

  validate(payload: JwtPayload): { userId: string } {
    if (payload.type !== 'access') {
      throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN', message: '令牌类型无效' });
    }
    return { userId: payload.sub };
  }
}
