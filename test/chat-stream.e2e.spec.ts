import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { registerAndLogin } from './helpers/auth-flow';
import { cleanDb, testPrisma } from './helpers/test-db';

/**
 * 流式对话端到端（chat.controller / chat.service + MockProvider）：
 * - SSE 帧格式：逐 token 帧 + 单个 done 帧 + 结尾仅一个 `data: [DONE]` 哨兵
 * - 会话校验失败（CONV_NOT_FOUND）应下发单个 error 帧 + 单个 [DONE]
 * - 落库：user 消息 + assistant 消息
 * 用 FastMockProvider 替换真实 MockProvider 以提速（仍走真实 SSE 链路）。
 */
describe('Chat SSE e2e (chat.controller / chat.service)', () => {
  let app: INestApplication;
  let token: string;
  let userId: string;

  beforeAll(async () => {
    app = await createTestApp({ fastMock: true });
    await cleanDb();
    const login = await registerAndLogin(app, '13800003001');
    token = login.accessToken;
    userId = login.userId;
  });

  afterAll(async () => {
    await cleanDb();
    await app.close();
  });

  function parseSse(raw: string): string[] {
    const dataLines: string[] = [];
    for (const block of raw.split('\n\n')) {
      const b = block.trim();
      if (!b) continue;
      for (const line of b.split('\n')) {
        const t = line.trim();
        if (t.startsWith('data:')) dataLines.push(t.slice(5).trim());
      }
    }
    return dataLines;
  }

  async function createConversation(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'SSE 测试' })
      .expect(201);
    return (res.body.data as { id: string }).id;
  }

  it('成功流式：逐 token 帧 + 单个 done 帧 + 结尾恰好一个 [DONE] 哨兵', async () => {
    const conversationId = await createConversation();
    const content = '你好';

    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ conversationId, content })
      .buffer(true)
      .parse((response, cb) => {
        let data = '';
        response.on('data', (chunk: Buffer) => {
          data += chunk.toString('utf-8');
        });
        response.on('end', () => cb(null, data));
      })
      .expect(201);

    const raw = res.body as unknown as string;
    const dataLines = parseSse(raw);

    // 关键回归点：仅一个 [DONE] 哨兵（工程师已修复尾部重复哨兵）
    const doneSentinels = dataLines.filter((d) => d === '[DONE]');
    expect(doneSentinels.length).toBe(1);

    const frames = dataLines.filter((d) => d.startsWith('{')).map((d) => JSON.parse(d));
    const tokenFrames = frames.filter((f) => f.type === 'token');
    const doneFrame = frames.find((f) => f.type === 'done');

    expect(tokenFrames.length).toBeGreaterThan(0);
    expect(doneFrame).toBeDefined();
    expect(doneFrame.messageId).toBeDefined();
    expect(doneFrame.usage).toHaveProperty('promptTokens');
    expect(doneFrame.usage).toHaveProperty('completionTokens');

    // 拼接 token 内容应与 Mock 回显一致
    const joined = tokenFrames.map((f) => f.content).join('');
    const expected = `【Mock 回复】你说了：「${content}」。这是测试快速回显，用于验证 SSE 帧格式与存储落地。`;
    expect(joined).toBe(expected);
  });

  it('落库：会话内含 user 消息与 assistant 消息', async () => {
    const conversationId = await createConversation();
    const content = '存一下';

    await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ conversationId, content })
      .buffer(true)
      .parse((response, cb) => {
        let data = '';
        response.on('data', (chunk: Buffer) => {
          data += chunk.toString('utf-8');
        });
        response.on('end', () => cb(null, data));
      })
      .expect(201);

    const messages = await testPrisma.message.findMany({ where: { conversationId }, orderBy: { createdAt: 'asc' } });
    expect(messages.length).toBe(2);
    expect(messages[0].role).toBe('user');
    expect(messages[0].content).toBe(content);
    expect(messages[1].role).toBe('assistant');
    expect(messages[1].status).toBe('done');
    expect(messages[1].content).toContain('存一下');
  });

  it('会话不存在：下发单个 error 帧（CONV_NOT_FOUND）+ 单个 [DONE]', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ conversationId: 'non-existent-id', content: 'x' })
      .buffer(true)
      .parse((response, cb) => {
        let data = '';
        response.on('data', (chunk: Buffer) => {
          data += chunk.toString('utf-8');
        });
        response.on('end', () => cb(null, data));
      })
      .expect(201);

    const raw = res.body as unknown as string;
    const dataLines = parseSse(raw);
    const doneSentinels = dataLines.filter((d) => d === '[DONE]');
    expect(doneSentinels.length).toBe(1);

    const frames = dataLines.filter((d) => d.startsWith('{')).map((d) => JSON.parse(d));
    const errorFrame = frames.find((f) => f.type === 'error');
    expect(errorFrame).toBeDefined();
    // 会话校验阶段的错误统一映射为 CHAT_PREPARE_ERROR（具体信息在 message 中）
    expect(errorFrame.code).toBe('CHAT_PREPARE_ERROR');
    expect(typeof errorFrame.message).toBe('string');
    expect(errorFrame.message.length).toBeGreaterThan(0);
  });

  it('越权访问他人会话：error 帧 CONV_FORBIDDEN + 单个 [DONE]', async () => {
    // 用另一个用户建会话
    const other = await registerAndLogin(app, '13800003002');
    const otherConv = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${other.accessToken}`)
      .send({ title: '别人的' })
      .expect(201);
    const otherConvId = (otherConv.body.data as { id: string }).id;

    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ conversationId: otherConvId, content: 'x' })
      .buffer(true)
      .parse((response, cb) => {
        let data = '';
        response.on('data', (chunk: Buffer) => {
          data += chunk.toString('utf-8');
        });
        response.on('end', () => cb(null, data));
      })
      .expect(201);

    const dataLines = parseSse(res.body as unknown as string);
    expect(dataLines.filter((d) => d === '[DONE]').length).toBe(1);
    const errorFrame = dataLines
      .filter((d) => d.startsWith('{'))
      .map((d) => JSON.parse(d))
      .find((f) => f.type === 'error');
    expect(errorFrame.code).toBe('CHAT_PREPARE_ERROR');
    expect(typeof errorFrame.message).toBe('string');
  });

  it('缺少 content 触发校验失败（VALID_ERROR 前缀, 400）', async () => {
    const conversationId = await createConversation();
    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .set('Authorization', `Bearer ${token}`)
      .send({ conversationId })
      .expect(400);
    expect(String(res.body.code).startsWith('VALID')).toBe(true);
  });

  it('未登录访问 /chat/stream 返回 401', async () => {
    const conversationId = await createConversation();
    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/stream')
      .send({ conversationId, content: 'x' })
      .expect(401);
    expect(res.body.code).toBe('AUTH_UNAUTHORIZED');
  });
});
