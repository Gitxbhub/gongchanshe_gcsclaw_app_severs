import { IsOptional, IsString } from 'class-validator';

/** POST /api/v1/auth/bind 请求体（绑定第三方到当前用户） */
export class BindDto {
  @IsString()
  provider!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  idToken?: string;
}
