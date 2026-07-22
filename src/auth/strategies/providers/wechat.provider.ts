import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Provider, ThirdPartyPayload, ThirdPartyVerifier, VerifiedIdentity } from '../third-party.verifier';

/**
 * 微信 provider：用 authorization code 调微信接口换 openid。
 * 需 env：WECHAT_APPID / WECHAT_SECRET。凭证缺失时仅不注册（不阻断启动）。
 * 注：本期前端 SDK（fluwx）为 P2，dev 构建用 mock 入口即可端到端跑通。
 */
@Injectable()
export class WechatProvider implements ThirdPartyVerifier {
  readonly provider: Provider = 'wechat';

  constructor(private readonly config: ConfigService) {}

  async verify(payload: ThirdPartyPayload): Promise<VerifiedIdentity> {
    const appid = this.config.get<string>('WECHAT_APPID');
    const secret = this.config.get<string>('WECHAT_SECRET');
    if (!appid || !secret) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_NOT_SUPPORTED', message: '微信登录未配置' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const code = payload.code;
    if (!code) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '缺少微信授权 code' },
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      const { data } = await axios.get('https://api.weixin.qq.com/sns/oauth2/access_token', {
        params: { appid, secret, code, grant_type: 'authorization_code' },
      });
      if (!data || !data.openid) {
        throw new HttpException(
          { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '微信授权校验失败' },
          HttpStatus.BAD_REQUEST,
        );
      }
      return {
        providerUserId: data.openid as string,
        profile: {
          displayName: data.nickname as string | undefined,
          avatarUrl: data.headimgurl as string | undefined,
        },
      };
    } catch (e) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new HttpException(
        { code: 'AUTH_PROVIDER_VERIFY_FAILED', message: '微信授权校验失败' },
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
