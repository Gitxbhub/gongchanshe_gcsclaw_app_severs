import { IsOptional, IsString } from 'class-validator';

/** POST /api/v1/chat/stream 请求体（SSE 流式对话） */
export class ChatStreamDto {
  @IsString()
  conversationId!: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  modelId?: string;
}
