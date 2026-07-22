import { IsBoolean, IsOptional, IsString } from 'class-validator';

/** PATCH /api/v1/conversations/:id 请求体（改名 / 归档；version 自动 +1） */
export class UpdateConversationDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}
