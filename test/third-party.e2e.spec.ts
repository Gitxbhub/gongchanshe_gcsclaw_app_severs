import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { cleanDb, seedModelProviders } from './helpers/test-db';

/**
 * 第三方登录（R11）端到端：
 * - dev-mock 第三方登录（新建 / 命中）发同体系 JWT，isNew 正确
 * - 未配置的 provider 返回 AUTH_PROVIDER_NOT_SUPPORTED
 * - GET /linked 需登录；bind 后列表出现；重复 bind 返回 AUTH_ALREADY_BOUND
 * - unbind 正常解绑；解绑最后一个有效登录方式返回 AUTH_CANNOT_UNBIND_LAST
 * 全程使用 dev provider（OAUTH_DEV_ENABLED 默认开），真实 provider 因测试环境无凭证不注册。
 */
describe('Third-party auth e2e (R11)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await cleanDb();
    await seedModelProviders();
  });

  afterAll(async () => {
    await cleanDb();
    await app.close();
  });

  it('dev-mock 第三方登录：新建账号返回 token + isNew=true', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'alice' })
      .expect(201);

    expect(res.body.code).toBe(0);
    const { accessToken, refreshToken, user, isNew } = res.body.data as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; displayName: string | null };
      isNew: boolean;
    };
    expect(typeof accessToken).toBe('string');
    expect(accessToken.length).toBeGreaterThan(10);
    expect(typeof refreshToken).toBe('string');
    expect(user.id).toBeDefined();
    expect(isNew).toBe(true);
    expect(user.displayName).toBe('DevUser(alice)');
  });

  it('dev-mock 同 code 再次登录：命中已有账号 isNew=false', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'alice' })
      .expect(201);

    expect(res.body.code).toBe(0);
    expect((res.body.data as { isNew: boolean }).isNew).toBe(false);
  });

  it('未配置的 provider 返回 AUTH_PROVIDER_NOT_SUPPORTED (400)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'wechat', code: 'x' })
      .expect(400);

    expect(res.body.code).toBe('AUTH_PROVIDER_NOT_SUPPORTED');
  });

  it('GET /linked 无 token 返回 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/linked').expect(401);
    expect(res.body.code).toBe('AUTH_UNAUTHORIZED');
  });

  it('bind 后 /linked 出现 dev；重复 bind 返回 AUTH_ALREADY_BOUND；unbind 成功', async () => {
    // 用 OTP 建一个已登录用户（拥有 phone 这一有效登录方式）
    const phone = '13900001111';
    await request(app.getHttpServer()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    // 绑定 dev
    const bind = await request(app.getHttpServer())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev', code: 'bob' })
      .expect(201);
    expect(bind.body.code).toBe(0);
    expect((bind.body.data as { provider: string }).provider).toBe('dev');

    // 列表含 dev
    const linked = await request(app.getHttpServer())
      .get('/api/v1/auth/linked')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(linked.body.code).toBe(0);
    expect(
      (linked.body.data as Array<{ provider: string }>).map((l) => l.provider),
    ).toContain('dev');

    // 重复绑定同 provider → 409
    const dup = await request(app.getHttpServer())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev', code: 'bob' })
      .expect(409);
    expect(dup.body.code).toBe('AUTH_ALREADY_BOUND');

    // 解绑 → 成功
    const unbind = await request(app.getHttpServer())
      .post('/api/v1/auth/unbind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev' })
      .expect(201);
    expect(unbind.body.code).toBe(0);

    // 解绑后列表为空
    const linked2 = await request(app.getHttpServer())
      .get('/api/v1/auth/linked')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((linked2.body.data as unknown[]).length).toBe(0);
  });

  it('解绑最后一个有效登录方式返回 AUTH_CANNOT_UNBIND_LAST (400)', async () => {
    // 仅含一个 dev 第三方绑定的账号（无 phone / email）
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'only-link' })
      .expect(201);
    const token = (login.body.data as { accessToken: string }).accessToken;

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/unbind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev' })
      .expect(400);

    expect(res.body.code).toBe('AUTH_CANNOT_UNBIND_LAST');
  });
});
