import { Body, Controller, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ChatService } from './chat.service';
import { ChatStreamDto } from './dto/chat-stream.dto';
import { MessageEvent } from 'rxjs';

/**
 * 流式对话接口：
 * POST /api/v1/chat/stream
 * - 校验 Bearer access token（JwtAuthGuard）
 * - 手动写入 text/event-stream，逐事件下发 SSE 帧，结尾 data: [DONE]
 * 采用 POST + @Res 以携带 JSON 请求体（与契约一致）。
 */
@Controller('v1/chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('stream')
  async stream(@Body() dto: ChatStreamDto, @Req() req: Request, @Res() res: Response): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const userId = (req.user as { userId: string }).userId;

    const subscription = this.chatService.stream(dto, userId).subscribe({
      next: (event: MessageEvent) => {
        const data =
          typeof event.data === 'string' ? event.data : JSON.stringify(event.data);
        res.write(`data: ${data}\n\n`);
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        res.write(`data: ${JSON.stringify({ type: 'error', code: 'CHAT_ERROR', message })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      },
      complete: () => {
        res.write('data: [DONE]\n\n');
        res.end();
      },
    });

    req.on('close', () => {
      subscription.unsubscribe();
      if (!res.writableEnded) {
        res.end();
      }
    });
  }
}
