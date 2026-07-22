import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { cleanDb, seedModelProviders } from './helpers/test-db';

/**
 * 鉴权端到端：send-code → verify(拿token) → /me → refresh → logout
 * + 异常路径：错误验证码、缺 target、无 token 访问受保护接口。
 */
describe('Auth e2e (auth.controller / auth.service)', () => {
  let app: INestApplication;
  const phone = '13800001001';

  beforeAll(async () => {
    app = await createTestApp();
    await cleanDb();
  });

  afterAll(async () => {
    await cleanDb();
    await app.close();
  });

  it('send-code 返回 codeSent=true', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone }).expect(201);
    expect(res.body.code).toBe(0);
    expect(res.body.data).toEqual({ codeSent: true });
    expect(res.body.message).toBe('ok');
  });

  it('verify 使用正确验证码后签发 access/refresh token 与 user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '123456' })
      .expect(201);

    expect(res.body.code).toBe(0);
    const { accessToken, refreshToken, expiresIn, user } = res.body.data;
    expect(typeof accessToken).toBe('string');
    expect(accessToken.length).toBeGreaterThan(10);
    expect(typeof refreshToken).toBe('string');
    expect(expiresIn).toBe(900); // parseExpiry('15m') = 900
    expect(user.id).toBeDefined();
    expect(user.phone).toBe(phone);
  });

  it('verify 使用错误验证码返回 AUTH_INVALID_CODE (400)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '000000' })
      .expect(400);

    expect(res.body.code).toBe('AUTH_INVALID_CODE');
    expect(res.body.data).toBeNull();
    expect(typeof res.body.message).toBe('string');
  });

  it('verify 缺少 phone/email 返回 VALID_MISSING_TARGET (400)', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/verify').send({ code: '123456' }).expect(400);
    expect(res.body.code).toBe('VALID_MISSING_TARGET');
  });

  it('send-code 不提供任何 target 返回 VALID_MISSING_TARGET (400)', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({}).expect(400);
    expect(res.body.code).toBe('VALID_MISSING_TARGET');
  });

  it('/me 带 token 返回当前用户，无 token 返回 AUTH_UNAUTHORIZED (401)', async () => {
    // 登录拿 token
    await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(app.getHttpServer()).post('/api/v1/auth/verify').send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    // 带 token
    const ok = await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(ok.body.code).toBe(0);
    expect((ok.body.data as { id: string }).id).toBeDefined();

    // 无 token
    const noToken = await request(app.getHttpServer()).get('/api/v1/me').expect(401);
    expect(noToken.body.code).toBe('AUTH_UNAUTHORIZED');

    // 非法 token
    const badToken = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', 'Bearer not-a-valid-jwt')
      .expect(401);
    expect(badToken.body.code).toBe('AUTH_UNAUTHORIZED');
  });

  it('verify 拿到的 token 可用于 refresh 换取新令牌', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(app.getHttpServer()).post('/api/v1/auth/verify').send({ phone, code: '123456' });
    const refreshToken = (login.body.data as { refreshToken: string }).refreshToken;

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(201);

    expect(res.body.code).toBe(0);
    expect(typeof (res.body.data as { accessToken: string }).accessToken).toBe('string');
    expect(typeof (res.body.data as { refreshToken: string }).refreshToken).toBe('string');
  });

  it('refresh 使用非法令牌返回 AUTH_INVALID_TOKEN (401)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'garbage.token.value' })
      .expect(401);
    expect(res.body.code).toBe('AUTH_INVALID_TOKEN');
  });

  it('refresh 使用 access token（类型错误）返回 AUTH_INVALID_TOKEN (401)', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(app.getHttpServer()).post('/api/v1/auth/verify').send({ phone, code: '123456' });
    const accessToken = (login.body.data as { accessToken: string }).accessToken;

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: accessToken }) // 把 access 当 refresh 用
      .expect(401);
    expect(res.body.code).toBe('AUTH_INVALID_TOKEN');
  });

  it('logout 带 token 返回 ok', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(app.getHttpServer()).post('/api/v1/auth/verify').send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(res.body.code).toBe(0);
    expect(res.body.data).toEqual({ ok: true });
  });
});
