import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { cleanDb, seedModelProviders, testPrisma } from './helpers/test-db';

/**
 * QA 补充边界 / 异常用例（R11 第三方登录）。
 * 设计依据：docs/system_design_r11.md §3.3 与 §8.2。
 * 测试环境仅 dev provider 注册；wechat/apple/google 因无凭证不注册。
 *
 * 覆盖：
 * ① GOOGLE_ENABLED=false → /auth/third-party google → AUTH_PROVIDER_NOT_SUPPORTED
 * ①b 非法 provider 枚举 → AUTH_PROVIDER_NOT_SUPPORTED
 * ② 已绑定某 provider 后再次 bind 同 provider（不同 code）→ AUTH_ALREADY_BOUND
 * ②b bind 未配置 provider(wechat) → AUTH_PROVIDER_NOT_SUPPORTED（bind 路径同样受 registry 门控）
 * ③ phone+email+1link 解绑 link → 成功（设计正确：phone/email 保留，不应误报 LAST）
 * ④ remaining 算法真正触发：仅含单一 link（无 phone/email）解绑 → AUTH_CANNOT_UNBIND_LAST（兜底保护生效）
 * ⑤ dev 同一 providerUserId 二次登录命中已有账号（isNew=false，userId 稳定；不同 code 不同用户）
 * ⑥ 绑定已被其他用户占用的 providerUserId → AUTH_PROVIDER_USER_CONFLICT
 */
describe('Third-party auth boundary & exception (R11) — QA', () => {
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

  const http = () => app.getHttpServer();

  // ① GOOGLE_ENABLED=false（测试环境默认）→ google 未注册 → NOT_SUPPORTED
  it('① /auth/third-party provider=google → AUTH_PROVIDER_NOT_SUPPORTED (400)', async () => {
    const res = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'google', idToken: 'any.invalid.token' })
      .expect(400);
    expect(res.body.code).toBe('AUTH_PROVIDER_NOT_SUPPORTED');
  });

  // ①b 非法 provider 字符串同样未被注册 → NOT_SUPPORTED
  it('①b /auth/third-party 非法 provider(facebook) → AUTH_PROVIDER_NOT_SUPPORTED (400)', async () => {
    const res = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'facebook' })
      .expect(400);
    expect(res.body.code).toBe('AUTH_PROVIDER_NOT_SUPPORTED');
  });

  // ② 已绑定 dev 的 OTP 用户，再次 bind dev（不同 code）→ ALREADY_BOUND
  it('② 已绑定 dev 后再次 bind dev（不同 code）→ AUTH_ALREADY_BOUND (409)', async () => {
    const phone = '13900009111';
    await request(http()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(http())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    const first = await request(http())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev', code: 'qa-bind-2a' })
      .expect(201);
    expect(first.body.code).toBe(0);

    const dup = await request(http())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev', code: 'qa-bind-2b-different' })
      .expect(409);
    expect(dup.body.code).toBe('AUTH_ALREADY_BOUND');
  });

  // ②b bind 未配置 provider(wechat) → NOT_SUPPORTED（bind 路径同样受 registry 门控）
  it('②b /auth/bind provider=wechat → AUTH_PROVIDER_NOT_SUPPORTED (400)', async () => {
    const phone = '13900009222';
    await request(http()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(http())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    const res = await request(http())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'wechat', code: 'x' })
      .expect(400);
    expect(res.body.code).toBe('AUTH_PROVIDER_NOT_SUPPORTED');
  });

  // ③ phone+email+1link 用户解绑 link → 成功（remaining=2>0，不误报 LAST）
  //    注：任务简报建议此处返回 AUTH_CANNOT_UNBIND_LAST，但与设计 §3.3.4/§8.2 冲突
  //    （仅当 remaining<=0 才拦截）；按设计正确行为断言成功。
  it('③ phone+email+1link 解绑 link → 成功(201)，不误报 AUTH_CANNOT_UNBIND_LAST', async () => {
    const login = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-link-3' })
      .expect(201);
    const token = (login.body.data as { accessToken: string }).accessToken;
    const userId = (login.body.data as { user: { id: string } }).user.id;

    // 为该用户补齐 phone+email，形成 phone+email+1link（3 种登录方式）
    await testPrisma.user.update({
      where: { id: userId },
      data: { phone: '13900009333', email: 'qa_boundary3@example.com' },
    });

    const res = await request(http())
      .post('/api/v1/auth/unbind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev' })
      .expect(201);
    expect(res.body.code).toBe(0);

    // 验证 link 已移除，但 phone/email 仍保留
    const after = await testPrisma.user.findUnique({
      where: { id: userId },
      include: { accountLinks: true },
    });
    expect(after?.accountLinks.length).toBe(0);
    expect(after?.phone).toBe('13900009333');
    expect(after?.email).toBe('qa_boundary3@example.com');
  });

  // ④ remaining 算法真正触发：仅含单一 link（无 phone/email）解绑 → AUTH_CANNOT_UNBIND_LAST
  it('④ 仅单一 link（无 phone/email）解绑 → AUTH_CANNOT_UNBIND_LAST (400)，且 link 未被删', async () => {
    const login = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-only-link-4' })
      .expect(201);
    const token = (login.body.data as { accessToken: string }).accessToken;
    const userId = (login.body.data as { user: { id: string } }).user.id;

    const res = await request(http())
      .post('/api/v1/auth/unbind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev' })
      .expect(400);
    expect(res.body.code).toBe('AUTH_CANNOT_UNBIND_LAST');

    // 兜底保护：解绑未执行，link 仍在
    const after = await testPrisma.user.findUnique({
      where: { id: userId },
      include: { accountLinks: true },
    });
    expect(after?.accountLinks.length).toBe(1);
  });

  // ⑤ dev 同一 providerUserId 第二次登录命中已有账号（isNew=false），不同 code 不同用户
  it('⑤ dev 同 providerUserId 二次登录命中(isNew=false, userId 稳定)；不同 code 不同用户', async () => {
    const first = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-persist-5' })
      .expect(201);
    const firstUser = first.body.data as { user: { id: string }; isNew: boolean };
    expect(firstUser.isNew).toBe(true);
    const firstId = firstUser.user.id;

    const second = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-persist-5' })
      .expect(201);
    const secondData = second.body.data as { user: { id: string }; isNew: boolean };
    expect(secondData.isNew).toBe(false);
    expect(secondData.user.id).toBe(firstId);

    // 不同 code → 不同 providerUserId → 不同用户（自动建号）
    const other = await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-other-5' })
      .expect(201);
    const otherData = other.body.data as { user: { id: string }; isNew: boolean };
    expect(otherData.isNew).toBe(true);
    expect(otherData.user.id).not.toBe(firstId);
  });

  // ⑥ 绑定一个已被其他用户占用的 providerUserId → AUTH_PROVIDER_USER_CONFLICT
  it('⑥ 绑定已被其他用户占用的 providerUserId → AUTH_PROVIDER_USER_CONFLICT (409)', async () => {
    // 用户 A 通过 dev 登录占用 providerUserId=dev_qa-shared-6
    await request(http())
      .post('/api/v1/auth/third-party')
      .send({ provider: 'dev', code: 'qa-shared-6' })
      .expect(201);

    // 用户 B（OTP 登录）尝试绑定同一 dev code
    const phone = '13900009444';
    await request(http()).post('/api/v1/auth/send-code').send({ phone });
    const login = await request(http())
      .post('/api/v1/auth/verify')
      .send({ phone, code: '123456' });
    const token = (login.body.data as { accessToken: string }).accessToken;

    const res = await request(http())
      .post('/api/v1/auth/bind')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'dev', code: 'qa-shared-6' })
      .expect(409);
    expect(res.body.code).toBe('AUTH_PROVIDER_USER_CONFLICT');
  });
});
