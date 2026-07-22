import { IsString } from 'class-validator';

/** POST /api/v1/auth/refresh 请求体 */
export class RefreshDto {
  @IsString()
  refreshToken!: string;
}
