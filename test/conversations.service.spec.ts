import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { ConversationsService } from '../src/conversations/conversations.service';
import { ConversationEntity } from '../src/conversations/entities/conversation.entity';

function conv(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'c-1',
    userId: 'u-1',
    title: '新对话',
    modelId: 'mock',
    isArchived: false,
    version: 1,
    lastMessageAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function build() {
  const prisma = {
    conversation: {
      findMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    message: { findMany: jest.fn() },
  } as any;
  const service = new ConversationsService(prisma);
  return { service, prisma };
}

describe('ConversationsService 单元', () => {
  it('list：limit=3 时请求 take=4，返回 3 条并给出 nextCursor（游标分页正确）', async () => {
    const { service, prisma } = build();
    const rows = [conv({ id: 'a' }), conv({ id: 'b' }), conv({ id: 'c' }), conv({ id: 'd' })] as any;
    prisma.conversation.findMany.mockResolvedValue(rows);

    const res = await service.list('u-1', undefined, 3);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 4, where: { userId: 'u-1', isArchived: false } }),
    );
    expect(res.items.length).toBe(3);
    expect(res.nextCursor).toBe('c'); // 第三条的 id 作为游标
  });

  it('list：limit 超过 50 被截断到 50', async () => {
    const { service, prisma } = build();
    prisma.conversation.findMany.mockResolvedValue(Array.from({ length: 51 }, (_, i) => conv({ id: `x${i}` })) as any);
    const res = await service.list('u-1', undefined, 9999);
    expect(res.items.length).toBe(50);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 51 }));
  });

  it('list：limit<=0 被规整为 1', async () => {
    const { service, prisma } = build();
    prisma.conversation.findMany.mockResolvedValue([conv({ id: 'only' })] as any);
    await service.list('u-1', undefined, 0);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2 }));
  });

  it('create：缺省 title=新对话、modelId=mock', async () => {
    const { service, prisma } = build();
    prisma.conversation.create.mockResolvedValue(conv({ title: '新对话', modelId: 'mock' }) as any);
    const res = await service.create('u-1', {} as any);
    expect(prisma.conversation.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { userId: 'u-1', title: '新对话', modelId: 'mock' } }),
    );
    expect(res.title).toBe('新对话');
    expect(res.modelId).toBe('mock');
  });

  it('create：可指定 title 与 modelId', async () => {
    const { service, prisma } = build();
    prisma.conversation.create.mockResolvedValue(conv({ title: 'T', modelId: 'openai-compatible' }) as any);
    const res = await service.create('u-1', { title: 'T', modelId: 'openai-compatible' } as any);
    expect(res.title).toBe('T');
    expect(res.modelId).toBe('openai-compatible');
  });

  it('detail：存在且属于本人，返回会话+消息', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conv() as any);
    prisma.message.findMany.mockResolvedValue([] as any);
    const res = await service.detail('u-1', 'c-1');
    expect(res.conversation.id).toBe('c-1');
    expect(res.messages).toEqual([]);
  });

  it('detail：不存在抛 CONV_NOT_FOUND', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(null);
    await expect(service.detail('u-1', 'c-x')).rejects.toBeInstanceOf(NotFoundException);
    try {
      await service.detail('u-1', 'c-x');
    } catch (e) {
      expect((e as any).getResponse().code).toBe('CONV_NOT_FOUND');
    }
  });

  it('detail：他人会话抛 CONV_FORBIDDEN', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conv({ userId: 'other' }) as any);
    await expect(service.detail('u-1', 'c-1')).rejects.toBeInstanceOf(ForbiddenException);
    try {
      await service.detail('u-1', 'c-1');
    } catch (e) {
      expect((e as any).getResponse().code).toBe('CONV_FORBIDDEN');
    }
  });

  it('update：改名并 version 自动 +1', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conv({ version: 1 }) as any);
    prisma.conversation.update.mockResolvedValue(conv({ title: '新名', version: 2 }) as any);
    const res = await service.update('u-1', 'c-1', { title: '新名' } as any);
    expect(prisma.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { title: '新名', version: { increment: 1 } } }),
    );
    expect(res.title).toBe('新名');
    expect(res.version).toBe(2);
  });

  it('remove：成功返回 {ok:true}', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(conv() as any);
    prisma.conversation.delete.mockResolvedValue(conv() as any);
    const res = await service.remove('u-1', 'c-1');
    expect(res).toEqual({ ok: true });
  });

  it('remove：不存在抛 CONV_NOT_FOUND', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(null);
    await expect(service.remove('u-1', 'c-x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
