import { IsEmail, IsOptional, IsString } from 'class-validator';

/** POST /api/v1/auth/send-code 请求体 */
export class SendCodeDto {
  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}
