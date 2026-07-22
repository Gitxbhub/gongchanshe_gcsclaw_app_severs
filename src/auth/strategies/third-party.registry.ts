import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Provider, ThirdPartyVerifier } from './third-party.verifier';
import { DevMockProvider } from './providers/dev-mock.provider';
import { WechatProvider } from './providers/wechat.provider';
import { AppleProvider } from './providers/apple.provider';
import { GoogleProvider } from './providers/google.provider';

/**
 * 第三方校验器注册表（Strategy Registry）。
 * 模块初始化时根据环境变量「按需注册」各 provider：
 *   - dev-mock：默认开启（OAUTH_DEV_ENABLED !== 'false'）
 *   - wechat：需 WECHAT_APPID + WECHAT_SECRET
 *   - apple ：需 APPLE_AUD
 *   - google ：需 GOOGLE_ENABLED=true + GOOGLE_CLIENT_ID
 * 凭证缺失的 provider 不注册（即对外不可用，但不阻断应用启动）。
 */
@Injectable()
export class ThirdPartyRegistry implements OnModuleInit {
  private readonly map = new Map<Provider, ThirdPartyVerifier>();

  constructor(
    private readonly config: ConfigService,
    private readonly devMock: DevMockProvider,
    private readonly wechat: WechatProvider,
    private readonly apple: AppleProvider,
    private readonly google: GoogleProvider,
  ) {}

  onModuleInit(): void {
    const devEnabled = this.config.get<string>('OAUTH_DEV_ENABLED') !== 'false';
    if (devEnabled) {
      this.register(this.devMock);
    }

    const wechatAppid = this.config.get<string>('WECHAT_APPID');
    const wechatSecret = this.config.get<string>('WECHAT_SECRET');
    if (wechatAppid && wechatSecret) {
      this.register(this.wechat);
    }

    const appleAud = this.config.get<string>('APPLE_AUD');
    if (appleAud) {
      this.register(this.apple);
    }

    const googleEnabled = this.config.get<string>('GOOGLE_ENABLED') === 'true';
    const googleClientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (googleEnabled && googleClientId) {
      this.register(this.google);
    }
  }

  register(verifier: ThirdPartyVerifier): void {
    this.map.set(verifier.provider, verifier);
  }

  get(provider: Provider): ThirdPartyVerifier | undefined {
    return this.map.get(provider);
  }

  isEnabled(provider: Provider): boolean {
    return this.map.has(provider);
  }

  listEnabled(): Provider[] {
    return Array.from(this.map.keys());
  }
}
