import { IsEmail, IsOptional, IsString } from 'class-validator';

/** POST /api/v1/auth/verify 请求体（验证码登录 / 注册） */
export class VerifyDto {
  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  code!: string;
}
