import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService, LinkedProvider } from '../users/users.service';
import { UserEntity } from '../users/user.entity';
import { OtpService } from './otp.service';
import { JwtPayload } from './jwt.strategy';
import { SendCodeDto } from './dto/send-code.dto';
import { VerifyDto } from './dto/verify.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ThirdPartyLoginDto } from './dto/third-party-login.dto';
import { BindDto } from './dto/bind.dto';
import { UnbindDto } from './dto/unbind.dto';
import { ThirdPartyRegistry } from './strategies/third-party.registry';
import { Provider, VerifiedIdentity } from './strategies/third-party.verifier';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserEntity;
}

/** 第三方登录结果：在 AuthResult 基础上附带是否新建账号。 */
export interface ThirdPartyLoginResult extends AuthResult {
  isNew: boolean;
}

/**
 * 鉴权服务：发码、验证码登录/注册、刷新令牌、登出，
 * 以及 [增量 R11] 第三方一键登录 / 绑定 / 解绑 / 已绑列表。
 * 令牌：
 * - access（15m，type=access，sub=userId）
 * - refresh（30d，type=refresh，sub=userId）
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly otp: OtpService,
    private readonly config: ConfigService,
    private readonly usersService: UsersService,
    private readonly registry: ThirdPartyRegistry,
  ) {}

  async sendCode(dto: SendCodeDto): Promise<{ codeSent: boolean }> {
    const target = this.resolveTarget(dto.phone, dto.email);
    this.otp.generate(target);
    return { codeSent: true };
  }

  async verify(dto: VerifyDto): Promise<AuthResult> {
    const target = this.resolveTarget(dto.phone, dto.email);
    const ok = this.otp.verify(target, dto.code);
    if (!ok) {
      throw new HttpException(
        { code: 'AUTH_INVALID_CODE', message: '验证码错误或已过期' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const user = await this.usersService.findOrCreateByTarget(target);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.get<string>('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN', message: '刷新令牌无效或已过期' });
    }
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN', message: '刷新令牌类型无效' });
    }
    const user = await this.usersService.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({ code: 'AUTH_USER_NOT_FOUND', message: '用户不存在' });
    }
    return this.issueTokens(user);
  }

  // 无状态登出：客户端丢弃令牌即可；服务端黑名单为 P1 扩展点。
  async logout(): Promise<{ ok: true }> {
    return { ok: true };
  }

  issueTokens(user: UserEntity): AuthResult {
    const accessToken = this.jwt.sign(
      { sub: user.id, type: 'access' } as JwtPayload,
      { expiresIn: this.config.get<string>('JWT_EXPIRES_IN') ?? '15m' },
    );
    const refreshToken = this.jwt.sign(
      { sub: user.id, type: 'refresh' } as JwtPayload,
      { expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '30d' },
    );
    return {
      accessToken,
      refreshToken,
      expiresIn: this.parseExpiry(this.config.get<string>('JWT_EXPIRES_IN') ?? '15m'),
      user,
    };
  }

  // ---------------- 增量 R11：第三方登录 / 绑定 / 解绑 ----------------

  /**
   * 第三方一键登录 / 注册：
   * 1) 取 verifier（未注册 → AUTH_PROVIDER_NOT_SUPPORTED）
   * 2) verify 拿 providerUserId（失败 → AUTH_PROVIDER_VERIFY_FAILED）
   * 3) 命中已有绑定或自动建号（R11.5 / R11.6）
   * 4) 复用同一套 issueTokens 发 JWT
   */
  async thirdPartyLogin(dto: ThirdPartyLoginDto): Promise<ThirdPartyLoginResult> {
    const verifier = this.registry.get(dto.provider as Provider);
    if (!verifier) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_NOT_SUPPORTED', message: '该第三方登录方式未启用' },
        HttpStatus.BAD_REQUEST,
      );
    }
    let identity: VerifiedIdentity;
    try {
      identity = await verifier.verify({ code: dto.code, idToken: dto.idToken });
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '第三方身份校验失败' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const { user, isNew } = await this.usersService.findOrCreateByProvider(
      dto.provider,
      identity.providerUserId,
      identity.profile,
    );
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const tokens = this.issueTokens(user);
    return { ...tokens, isNew };
  }

  /** 绑定第三方到当前用户（需登录）。 */
  async bind(userId: string, dto: BindDto): Promise<LinkedProvider> {
    const verifier = this.registry.get(dto.provider as Provider);
    if (!verifier) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_NOT_SUPPORTED', message: '该第三方登录方式未启用' },
        HttpStatus.BAD_REQUEST,
      );
    }
    let identity: VerifiedIdentity;
    try {
      identity = await verifier.verify({ code: dto.code, idToken: dto.idToken });
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '第三方身份校验失败' },
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.usersService.bindProvider(userId, dto.provider, identity.providerUserId);
  }

  /** 解绑第三方（需登录）。 */
  async unbind(userId: string, dto: UnbindDto): Promise<{ ok: true }> {
    await this.usersService.unbindProvider(userId, dto.provider);
    return { ok: true };
  }

  /** 当前用户已绑定的第三方账号列表（需登录）。 */
  async listLinked(userId: string): Promise<LinkedProvider[]> {
    return this.usersService.listLinked(userId);
  }

  /** 解析 target：phone:xxx / email:xxx，确保二者不冲突。 */
  private resolveTarget(phone?: string, email?: string): string {
    if (phone && phone.length > 0) {
      return `phone:${phone}`;
    }
    if (email && email.length > 0) {
      return `email:${email}`;
    }
    throw new HttpException(
      { code: 'VALID_MISSING_TARGET', message: '手机号或邮箱至少提供一个' },
      HttpStatus.BAD_REQUEST,
    );
  }

  private parseExpiry(value: string): number {
    const match = /^(\d+)\s*(s|m|h|d)?$/.exec(value.trim());
    if (!match) {
      return 900;
    }
    const num = parseInt(match[1], 10);
    const unit = match[2] ?? 's';
    const multiplier = unit === 'd' ? 86400 : unit === 'h' ? 3600 : unit === 'm' ? 60 : 1;
    return num * multiplier;
  }
}
