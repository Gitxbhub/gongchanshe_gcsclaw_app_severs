import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MessageEvent } from 'rxjs';
import { Observable, concat, defer, from, of, switchMap, map, tap, catchError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { LlmChatMessage, ModelRole } from '../llm/provider.interface';
import { ChatStreamDto } from './dto/chat-stream.dto';

interface StreamContext {
  conversationId: string;
  messages: LlmChatMessage[];
  providerId: string;
  acc: string;
  error: boolean;
}

/**
 * 对话服务：组合「历史消息 + 本次用户输入」交给 LLM 网关流式生成，
 * 逐 token 以 SSE 事件下发；结束后把 user/assistant 消息落库（持久化）。
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmService,
    private readonly config: ConfigService,
  ) {}

  stream(dto: ChatStreamDto, userId: string): Observable<MessageEvent> {
    const self = this;

    const prepare$ = defer(() => from(self.prepare(dto, userId)));

    return prepare$.pipe(
      switchMap((ctx: StreamContext) =>
        concat(
          // 1) token 流
          self.llm.stream(ctx.providerId, { messages: ctx.messages }).pipe(
            tap({
              next: (token: string) => {
                ctx.acc += token;
              },
              error: () => {
                ctx.error = true;
              },
            }),
            map((token: string) => ({ data: { type: 'token', content: token } }) as MessageEvent),
            catchError((err: unknown) => {
              ctx.error = true;
              return of({
                data: {
                  type: 'error',
                  code: 'CHAT_STREAM_ERROR',
                  message: err instanceof Error ? err.message : String(err),
                },
              } as MessageEvent);
            }),
          ),
          // 2) 落库并下发 done 事件（含 usage / messageId）
          defer(() => from(self.persist(ctx))).pipe(
            map((result) => ({
              data: {
                type: 'done',
                usage: result.usage,
                messageId: result.assistantId,
              },
            }) as MessageEvent),
          ),
        ),
      ),
      // 准备阶段（会话校验/权限）失败：下发单个 error 事件 + [DONE] 哨兵
      catchError((err: unknown) =>
        concat(
          of({
            data: {
              type: 'error',
              code: 'CHAT_PREPARE_ERROR',
              message: err instanceof Error ? err.message : String(err),
            },
          } as MessageEvent),
        ),
      ),
    );
  }

  private async prepare(dto: ChatStreamDto, userId: string): Promise<StreamContext> {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: dto.conversationId },
    });
    if (!conv) {
      throw new HttpException({ code: 'CONV_NOT_FOUND', message: '会话不存在' }, HttpStatus.NOT_FOUND);
    }
    if (conv.userId !== userId) {
      throw new HttpException({ code: 'CONV_FORBIDDEN', message: '无权访问该会话' }, HttpStatus.FORBIDDEN);
    }

    const history = await this.prisma.message.findMany({
      where: { conversationId: conv.id },
      orderBy: { createdAt: 'asc' },
    });

    const messages: LlmChatMessage[] = history.map((m) => ({
      role: m.role as ModelRole,
      content: m.content,
    }));

    // 持久化本次用户消息
    await this.prisma.message.create({
      data: {
        conversationId: conv.id,
        role: 'user',
        content: dto.content,
        status: 'done',
      },
    });
    messages.push({ role: 'user', content: dto.content });

    const providerId =
      dto.modelId && dto.modelId.length > 0 ? dto.modelId : conv.modelId || this.llm.defaultProviderId;

    return {
      conversationId: conv.id,
      messages,
      providerId,
      acc: '',
      error: false,
    };
  }

  private async persist(ctx: StreamContext): Promise<{ assistantId: string; usage: { promptTokens: number; completionTokens: number } }> {
    const promptTokens = Math.ceil(ctx.messages.reduce((sum, m) => sum + m.content.length, 0) / 4);
    const completionTokens = Math.ceil(ctx.acc.length / 4);

    const assistant = await this.prisma.message.create({
      data: {
        conversationId: ctx.conversationId,
        role: 'assistant',
        content: ctx.acc,
        status: ctx.error ? 'error' : 'done',
        finishReason: ctx.error ? null : 'stop',
        tokensUsed: completionTokens,
      },
    });

    await this.prisma.conversation.update({
      where: { id: ctx.conversationId },
      data: {
        lastMessageAt: new Date(),
        version: { increment: 1 },
      },
    });

    return {
      assistantId: assistant.id,
      usage: { promptTokens, completionTokens },
    };
  }
}
