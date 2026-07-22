import { IsOptional, IsString } from 'class-validator';

/** POST /api/v1/conversations 请求体 */
export class CreateConversationDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  modelId?: string;
}
