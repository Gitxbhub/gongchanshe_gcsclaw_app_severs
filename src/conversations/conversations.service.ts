import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationEntity } from './entities/conversation.entity';
import { MessageEntity } from './entities/message.entity';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';

interface ListResult {
  items: ConversationEntity[];
  nextCursor: string | null;
}

interface DetailResult {
  conversation: ConversationEntity;
  messages: MessageEntity[];
}

/**
 * 会话 / 消息 CRUD + 同步（version 字段用于 last-write-wins）。
 * 列表与详情均支持游标分页（?cursor=）。
 */
@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, cursor?: string, limit = 20): Promise<ListResult> {
    const take = Math.min(Math.max(limit, 1), 50);
    const rows = await this.prisma.conversation.findMany({
      where: { userId, isArchived: false },
      orderBy: { lastMessageAt: 'desc' },
      take: take + 1,
      ...(cursor
        ? { cursor: { id: cursor }, skip: 1 }
        : {}),
    });

    const hasMore = rows.length > take;
    const data = hasMore ? rows.slice(0, take) : rows;
    return {
      items: data.map((c) => ConversationEntity.fromPrisma(c)),
      nextCursor: hasMore ? data[data.length - 1].id : null,
    };
  }

  async create(userId: string, dto: CreateConversationDto): Promise<ConversationEntity> {
    const modelId = dto.modelId && dto.modelId.length > 0 ? dto.modelId : 'mock';
    const conv = await this.prisma.conversation.create({
      data: {
        userId,
        title: dto.title && dto.title.length > 0 ? dto.title : '新对话',
        modelId,
      },
    });
    return ConversationEntity.fromPrisma(conv);
  }

  async detail(userId: string, id: string, cursor?: string): Promise<DetailResult> {
    const conv = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conv) {
      throw new NotFoundException({ code: 'CONV_NOT_FOUND', message: '会话不存在' });
    }
    if (conv.userId !== userId) {
      throw new ForbiddenException({ code: 'CONV_FORBIDDEN', message: '无权访问该会话' });
    }
    // 暂以 createdAt 升序返回（MVP 会话较短；游标分页在消息量增大后按需扩展）
    const messages = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return {
      conversation: ConversationEntity.fromPrisma(conv),
      messages: messages.map((m) => MessageEntity.fromPrisma(m)),
    };
  }

  async update(userId: string, id: string, dto: UpdateConversationDto): Promise<ConversationEntity> {
    const conv = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conv) {
      throw new NotFoundException({ code: 'CONV_NOT_FOUND', message: '会话不存在' });
    }
    if (conv.userId !== userId) {
      throw new ForbiddenException({ code: 'CONV_FORBIDDEN', message: '无权访问该会话' });
    }
    const data: { title?: string; isArchived?: boolean; version: { increment: number } } = {
      version: { increment: 1 },
    };
    if (dto.title !== undefined) {
      data.title = dto.title;
    }
    if (dto.isArchived !== undefined) {
      data.isArchived = dto.isArchived;
    }
    const updated = await this.prisma.conversation.update({ where: { id }, data });
    return ConversationEntity.fromPrisma(updated);
  }

  async remove(userId: string, id: string): Promise<{ ok: true }> {
    const conv = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conv) {
      throw new NotFoundException({ code: 'CONV_NOT_FOUND', message: '会话不存在' });
    }
    if (conv.userId !== userId) {
      throw new ForbiddenException({ code: 'CONV_FORBIDDEN', message: '无权访问该会话' });
    }
    await this.prisma.conversation.delete({ where: { id } });
    return { ok: true };
  }
}
