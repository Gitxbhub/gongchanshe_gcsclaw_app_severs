import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify, createRemoteJWKSet, JWTVerifyGetKey } from 'jose';
import { Provider, ThirdPartyPayload, ThirdPartyVerifier, VerifiedIdentity } from '../third-party.verifier';

const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';

/**
 * Apple provider：校验 identityToken（id_token）验签取 sub。
 * 用 jose 拉取 Apple JWKS 按 kid 验签并缓存。
 * 需 env：APPLE_AUD（Bundle / Service ID）。凭证缺失时仅不注册（不阻断启动）。
 * 注：本期前端 SDK（sign_in_with_apple）为 P2。
 */
@Injectable()
export class AppleProvider implements ThirdPartyVerifier {
  readonly provider: Provider = 'apple';
  private jwks?: JWTVerifyGetKey;

  constructor(private readonly config: ConfigService) {}

  private getJwks(): JWTVerifyGetKey {
    if (!this.jwks) {
      this.jwks = createRemoteJWKSet(new URL(APPLE_JWKS_URL));
    }
    return this.jwks;
  }

  async verify(payload: ThirdPartyPayload): Promise<VerifiedIdentity> {
    const aud = this.config.get<string>('APPLE_AUD');
    if (!aud) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_NOT_SUPPORTED', message: 'Apple 登录未配置' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const idToken = payload.idToken;
    if (!idToken) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '缺少 Apple id_token' },
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      const { payload: claims } = await jwtVerify(idToken, this.getJwks(), {
        issuer: 'https://appleid.apple.com',
        audience: aud,
      });
      const sub = claims.sub;
      if (!sub) {
        throw new HttpException(
          { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: 'Apple 身份校验失败' },
          HttpStatus.BAD_REQUEST,
        );
      }
      const name = claims.name as { firstName?: string; lastName?: string } | undefined;
      const displayName = name
        ? `${name.firstName ?? ''} ${name.lastName ?? ''}`.trim()
        : undefined;
      return {
        providerUserId: sub,
        profile: displayName ? { displayName } : undefined,
      };
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: 'Apple 身份校验失败' },
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
