/**
 * 第三方登录抽象层（v1.0 预留 AuthStrategy 的真正落地）。
 * 每个 provider（微信 / Apple / Google / dev-mock）实现 ThirdPartyVerifier，
 * 统一暴露 verify()：输入凭证 → 输出第三方用户唯一标识 + 可选资料。
 */

/** 支持的第三方 provider（与后端 schema AccountLink.provider 对齐）。 */
export type Provider = 'wechat' | 'apple' | 'google' | 'dev';

/** 第三方用户资料（自动建号时写入 User）。 */
export interface ProviderProfile {
  displayName?: string;
  avatarUrl?: string;
}

/** verify 返回的已校验身份。 */
export interface VerifiedIdentity {
  providerUserId: string;
  profile?: ProviderProfile;
}

/** 校验输入：code（微信 / dev）或 idToken（Apple / Google）。 */
export interface ThirdPartyPayload {
  code?: string;
  idToken?: string;
}

/** 第三方校验器统一接口。 */
export interface ThirdPartyVerifier {
  readonly provider: Provider;
  /** 校验凭证，返回第三方用户唯一标识；失败抛 HttpException(AUTH_PROVIDER_VERIFY_FAILED)。 */
  verify(payload: ThirdPartyPayload): Promise<VerifiedIdentity>;
}
