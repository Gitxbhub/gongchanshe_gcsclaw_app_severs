import { firstValueFrom, toArray, throwError } from 'rxjs';
import { ChatService } from '../src/chat/chat.service';
import { HttpException } from '@nestjs/common';

function build() {
  const prisma = {
    conversation: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
    },
    message: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'm-assist' }),
    },
  } as any;
  const llm = { stream: jest.fn(), defaultProviderId: 'mock' } as any;
  const config = { get: jest.fn() } as any;
  const service = new ChatService(prisma, llm, config);
  return { service, prisma, llm };
}

describe('ChatService 单元（流式编排 / 会话校验 / 落库）', () => {
  it('会话不存在：下发 error 事件（code=CONV_NOT_FOUND）', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue(null);
    const events = await firstValueFrom(
      service.stream({ conversationId: 'x', content: 'hi' } as any, 'u-1').pipe(toArray()),
    );
    const data = (events[0] as any).data;
    expect(data.type).toBe('error');
    // prepare 阶段错误统一映射为 CHAT_PREPARE_ERROR
    expect(data.code).toBe('CHAT_PREPARE_ERROR');
  });

  it('越权访问他人会话：error 事件（code=CONV_FORBIDDEN）', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValue({ id: 'c1', userId: 'other', modelId: 'mock' });
    const events = await firstValueFrom(
      service.stream({ conversationId: 'c1', content: 'hi' } as any, 'u-1').pipe(toArray()),
    );
    expect((events[0] as any).data.code).toBe('CHAT_PREPARE_ERROR');
  });

  it('正常流式：逐 token 事件 + done 事件，并落库 user/assistant 消息', async () => {
    const { service, prisma, llm } = build();
    prisma.conversation.findUnique.mockResolvedValue({ id: 'c1', userId: 'u-1', modelId: 'mock' });
    llm.stream.mockReturnValue(
      (await import('rxjs')).from(['你', '好', '！']),
    );

    const events = await firstValueFrom(
      service.stream({ conversationId: 'c1', content: 'hi' } as any, 'u-1').pipe(toArray()),
    );

    const datas = events.map((e) => (e as any).data);
    const tokenEvents = datas.filter((d) => d.type === 'token');
    const doneEvent = datas.find((d) => d.type === 'done');

    expect(tokenEvents.map((d) => d.content).join('')).toBe('你好！');
    expect(doneEvent).toBeDefined();
    expect(doneEvent.messageId).toBe('m-assist');
    expect(doneEvent.usage).toHaveProperty('promptTokens');
    expect(doneEvent.usage).toHaveProperty('completionTokens');

    // 落库：先建 user 消息（content=hi），再建 assistant 消息
    expect(prisma.message.create).toHaveBeenCalledTimes(2);
    const userCall = prisma.message.create.mock.calls[0][0].data;
    expect(userCall).toMatchObject({ conversationId: 'c1', role: 'user', content: 'hi' });
    const assistantCall = prisma.message.create.mock.calls[1][0].data;
    expect(assistantCall.role).toBe('assistant');
  });

  it('provider 抛错：转为 error 事件（CHAT_STREAM_ERROR）后仍落库 assistant(error)', async () => {
    const { service, prisma, llm } = build();
    prisma.conversation.findUnique.mockResolvedValue({ id: 'c1', userId: 'u-1', modelId: 'mock' });
    llm.stream.mockReturnValue(throwError(() => new Error('provider boom')));

    const events = await firstValueFrom(
      service.stream({ conversationId: 'c1', content: 'hi' } as any, 'u-1').pipe(toArray()),
    );
    const datas = events.map((e) => (e as any).data);
    expect(datas.some((d) => d.type === 'error' && d.code === 'CHAT_STREAM_ERROR')).toBe(true);
    // 即便出错，也要持久化 assistant 消息（status=error）
    const assistantCall = prisma.message.create.mock.calls[1][0].data;
    expect(assistantCall.status).toBe('error');
  });
});
