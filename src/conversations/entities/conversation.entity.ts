import { Conversation } from '@prisma/client';

/** 会话对外实体（日期统一 ISO 8601 UTC 字符串）。 */
export class ConversationEntity {
  public readonly id: string;
  public readonly userId: string;
  public readonly title: string;
  public readonly modelId: string;
  public readonly isArchived: boolean;
  public readonly version: number;
  public readonly lastMessageAt: string | null;
  public readonly createdAt: string;
  public readonly updatedAt: string;

  constructor(partial: Partial<ConversationEntity>) {
    this.id = partial.id as string;
    this.userId = partial.userId as string;
    this.title = partial.title as string;
    this.modelId = partial.modelId as string;
    this.isArchived = partial.isArchived as boolean;
    this.version = partial.version as number;
    this.lastMessageAt = partial.lastMessageAt ?? null;
    this.createdAt = partial.createdAt as string;
    this.updatedAt = partial.updatedAt as string;
  }

  static fromPrisma(c: Conversation): ConversationEntity {
    return new ConversationEntity({
      id: c.id,
      userId: c.userId,
      title: c.title,
      modelId: c.modelId,
      isArchived: c.isArchived,
      version: c.version,
      lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    });
  }
}
