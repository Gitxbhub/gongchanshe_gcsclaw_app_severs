import { IsString } from 'class-validator';

/** POST /api/v1/auth/unbind 请求体（解绑第三方） */
export class UnbindDto {
  @IsString()
  provider!: string;
}
