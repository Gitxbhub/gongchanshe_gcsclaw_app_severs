import { IsOptional, IsString } from 'class-validator';

/** POST /api/v1/auth/third-party 请求体（第三方一键登录 / 注册） */
export class ThirdPartyLoginDto {
  /** provider：wechat | apple | google | dev */
  @IsString()
  provider!: string;

  /** 微信 code / dev-mock 任意或固定值 */
  @IsOptional()
  @IsString()
  code?: string;

  /** Apple identityToken / Google id_token */
  @IsOptional()
  @IsString()
  idToken?: string;
}
