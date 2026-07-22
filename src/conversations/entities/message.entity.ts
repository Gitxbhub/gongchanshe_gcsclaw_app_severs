import { Message } from '@prisma/client';

/** 消息对外实体（日期统一 ISO 8601 UTC 字符串）。 */
export class MessageEntity {
  public readonly id: string;
  public readonly conversationId: string;
  public readonly role: string;
  public readonly content: string;
  public readonly tokensUsed: number | null;
  public readonly status: string;
  public readonly finishReason: string | null;
  public readonly clientTempId: string | null;
  public readonly createdAt: string;

  constructor(partial: Partial<MessageEntity>) {
    this.id = partial.id as string;
    this.conversationId = partial.conversationId as string;
    this.role = partial.role as string;
    this.content = partial.content as string;
    this.tokensUsed = partial.tokensUsed ?? null;
    this.status = partial.status as string;
    this.finishReason = partial.finishReason ?? null;
    this.clientTempId = partial.clientTempId ?? null;
    this.createdAt = partial.createdAt as string;
  }

  static fromPrisma(m: Message): MessageEntity {
    return new MessageEntity({
      id: m.id,
      conversationId: m.conversationId,
      role: m.role,
      content: m.content,
      tokensUsed: m.tokensUsed,
      status: m.status,
      finishReason: m.finishReason,
      clientTempId: m.clientTempId,
      createdAt: m.createdAt.toISOString(),
    });
  }
}
