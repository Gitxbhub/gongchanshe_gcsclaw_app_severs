import request from 'supertest';
import { INestApplication } from '@nestjs/common';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  userId: string;
  phone: string;
}

/**
 * 走完整「发码 → 验证码登录」流程拿到 token（测试桩验证码固定为 123456）。
 * 不同用例传入不同手机号即可天然隔离用户数据。
 */
export async function registerAndLogin(
  app: INestApplication,
  phone = '13800000001',
): Promise<LoginResult> {
  const http = app.getHttpServer();
  await request(http).post('/api/v1/auth/send-code').send({ phone }).expect(201);
  const res = await request(http).post('/api/v1/auth/verify').send({ phone, code: '123456' }).expect(201);

  const data = res.body.data as { accessToken: string; refreshToken: string; user: { id: string } };
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    userId: data.user.id,
    phone,
  };
}
