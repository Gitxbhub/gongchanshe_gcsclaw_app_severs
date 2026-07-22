import { Injectable } from '@nestjs/common';
import { Provider, ThirdPartyPayload, ThirdPartyVerifier, VerifiedIdentity } from '../third-party.verifier';

/**
 * dev 本地 mock provider：零真实 OAuth 凭证即可跑通全链路。
 * 接受任意 / 固定 code，返回确定性 providerUserId（dev_<code>），
 * 便于开发与测试。受 OAUTH_DEV_ENABLED 控制（默认开启）。
 */
@Injectable()
export class DevMockProvider implements ThirdPartyVerifier {
  readonly provider: Provider = 'dev';

  async verify(payload: ThirdPartyPayload): Promise<VerifiedIdentity> {
    const code = payload.code ?? 'default';
    return {
      providerUserId: `dev_${code}`,
      profile: { displayName: `DevUser(${code})` },
    };
  }
}
