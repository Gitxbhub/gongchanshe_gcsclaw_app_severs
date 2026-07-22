import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify, createRemoteJWKSet, JWTVerifyGetKey } from 'jose';
import { Provider, ThirdPartyPayload, ThirdPartyVerifier, VerifiedIdentity } from '../third-party.verifier';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

/**
 * Google provider：校验 id_token 验签取 sub。
 * 用 jose 拉取 Google JWKS 验签。
 * 受 GOOGLE_ENABLED 配置门控；需 GOOGLE_CLIENT_ID（多 id 逗号分隔）。
 * 未开启 / 未配置时仅不注册（不暴露按钮 / 端点），代码预留。
 * 注：本期前端 SDK（google_sign_in）为 P2，合规后置时置 GOOGLE_ENABLED=false。
 */
@Injectable()
export class GoogleProvider implements ThirdPartyVerifier {
  readonly provider: Provider = 'google';
  private jwks?: JWTVerifyGetKey;

  constructor(private readonly config: ConfigService) {}

  private getJwks(): JWTVerifyGetKey {
    if (!this.jwks) {
      this.jwks = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
    }
    return this.jwks;
  }

  async verify(payload: ThirdPartyPayload): Promise<VerifiedIdentity> {
    const enabled = this.config.get<string>('GOOGLE_ENABLED') === 'true';
    const clientIds = (this.config.get<string>('GOOGLE_CLIENT_ID') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (!enabled || clientIds.length === 0) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_NOT_SUPPORTED', message: 'Google 登录未配置' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const idToken = payload.idToken;
    if (!idToken) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '缺少 Google id_token' },
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      const { payload: claims } = await jwtVerify(idToken, this.getJwks(), {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: clientIds,
      });
      const sub = claims.sub;
      if (!sub) {
        throw new HttpException(
          { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: 'Google 身份校验失败' },
          HttpStatus.BAD_REQUEST,
        );
      }
      const picture = claims.picture as string | undefined;
      const name = claims.name as string | undefined;
      return {
        providerUserId: sub,
        profile: { displayName: name, avatarUrl: picture },
      };
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: 'Google 身份校验失败' },
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
