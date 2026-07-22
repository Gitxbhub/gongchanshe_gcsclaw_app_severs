import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { registerAndLogin } from './helpers/auth-flow';
import { cleanDb, seedModelProviders } from './helpers/test-db';

/**
 * 会话 CRUD 端到端：create / list(游标分页) / detail / update / remove
 * + 鉴权与越权：无 token(401)、不存在(404)、其他用户会话(403)。
 */
describe('Conversations e2e (conversations.controller / service)', () => {
  let app: INestApplication;
  let userA: { accessToken: string; userId: string };
  let userB: { accessToken: string; userId: string };

  beforeAll(async () => {
    app = await createTestApp();
    await cleanDb();
    userA = await registerAndLogin(app, '13800002001');
    userB = await registerAndLogin(app, '13800002002');
  });

  afterAll(async () => {
    await cleanDb();
    await app.close();
  });

  it('未登录创建会话返回 401', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/conversations').send({ title: 'x' }).expect(401);
    expect(res.body.code).toBe('AUTH_UNAUTHORIZED');
  });

  it('创建会话使用默认值（title=新对话，modelId=mock）', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({})
      .expect(201);
    expect(res.body.code).toBe(0);
    const conv = res.body.data as { id: string; title: string; modelId: string; version: number };
    expect(conv.id).toBeDefined();
    expect(conv.title).toBe('新对话');
    expect(conv.modelId).toBe('mock');
    expect(conv.version).toBe(1);
  });

  it('创建会话可指定 title 与 modelId', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ title: '我的对话', modelId: 'openai-compatible' })
      .expect(201);
    const conv = res.body.data as { title: string; modelId: string };
    expect(conv.title).toBe('我的对话');
    expect(conv.modelId).toBe('openai-compatible');
  });

  it('list 返回当前用户的会话并支持游标分页', async () => {
    // 再建几个会话，凑够分页
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${userA.accessToken}`)
        .send({ title: `分页-${i}` })
        .expect(201);
    }
    const res = await request(app.getHttpServer())
      .get('/api/v1/conversations?limit=3')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(res.body.code).toBe(0);
    const items = res.body.data.items as unknown[];
    expect(items.length).toBe(3);
    expect(typeof res.body.data.nextCursor).toBe('string');

    // 翻页
    const page2 = await request(app.getHttpServer())
      .get(`/api/v1/conversations?limit=3&cursor=${res.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect((page2.body.data.items as unknown[]).length).toBeGreaterThan(0);
  });

  it('list 的 limit 超过 50 会被截断到 50', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/conversations?limit=9999')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect((res.body.data.items as unknown[]).length).toBeLessThanOrEqual(50);
  });

  it('detail 返回会话及消息，越权返回 403', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ title: '越权测试' })
      .expect(201);
    const id = (created.body.data as { id: string }).id;

    // 自己看
    const ok = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(ok.body.code).toBe(0);
    expect((ok.body.data.conversation as { id: string }).id).toBe(id);

    // 别人看 → 403
    const forbidden = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${id}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(403);
    expect(forbidden.body.code).toBe('CONV_FORBIDDEN');
  });

  it('detail 不存在的会话返回 404', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/conversations/non-existent-id')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(404);
    expect(res.body.code).toBe('CONV_NOT_FOUND');
  });

  it('update 改名 / 归档，并自动 version+1', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ title: '待改名' })
      .expect(201);
    const id = (created.body.data as { id: string }).id;
    const before = (created.body.data as { version: number }).version;

    const upd = await request(app.getHttpServer())
      .patch(`/api/v1/conversations/${id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ title: '已改名', isArchived: true })
      .expect(200);
    expect(upd.body.code).toBe(0);
    const conv = upd.body.data as { title: string; isArchived: boolean; version: number };
    expect(conv.title).toBe('已改名');
    expect(conv.isArchived).toBe(true);
    expect(conv.version).toBe(before + 1);
  });

  it('remove 删除会话后再次 detail 返回 404', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ title: '待删除' })
      .expect(201);
    const id = (created.body.data as { id: string }).id;

    const del = await request(app.getHttpServer())
      .delete(`/api/v1/conversations/${id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    expect(del.body.code).toBe(0);
    expect(del.body.data).toEqual({ ok: true });

    const after = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(404);
    expect(after.body.code).toBe('CONV_NOT_FOUND');
  });
});
