import { HttpException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/auth/auth.service';
import { UserEntity } from '../src/users/user.entity';

const userEntity = new UserEntity({
  id: 'u-1',
  phone: '13800000000',
  email: null,
  status: 'active',
  defaultModelId: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  lastLoginAt: null,
});

function buildService() {
  const prisma = { user: { update: jest.fn().mockResolvedValue(undefined) } } as any;
  const jwt = {
    sign: jest.fn((payload: { type: string }) => `tok-${payload.type}`),
    verifyAsync: jest.fn(),
  } as any;
  const otp = { generate: jest.fn().mockReturnValue('123456'), verify: jest.fn() } as any;
  const config = {
    get: jest.fn((k: string) => ({ JWT_SECRET: 's', JWT_EXPIRES_IN: '15m', JWT_REFRESH_EXPIRES_IN: '30d' }[k])),
  } as any;
  const usersService = {
    findOrCreateByTarget: jest.fn().mockResolvedValue(userEntity),
    findById: jest.fn().mockResolvedValue(userEntity),
    findOrCreateByProvider: jest.fn().mockResolvedValue({ user: userEntity, isNew: true }),
    bindProvider: jest
      .fn()
      .mockResolvedValue({ provider: 'dev', providerUserId: 'dev_x', createdAt: new Date().toISOString() }),
    unbindProvider: jest.fn().mockResolvedValue(undefined),
    listLinked: jest.fn().mockResolvedValue([]),
    countLoginMethods: jest.fn().mockResolvedValue(1),
  } as any;
  // [增量 R11] 第三方校验器注册表（单元测试桩：不启用任何 provider）
  const registry = {
    get: jest.fn().mockReturnValue(undefined),
    isEnabled: jest.fn().mockReturnValue(false),
    listEnabled: jest.fn().mockReturnValue([]),
  } as any;
  const service = new AuthService(prisma, jwt, otp, config, usersService, registry);
  return { service, prisma, jwt, otp, config, usersService };
}

function errCode(e: unknown): string {
  if (e instanceof HttpException) {
    const r = e.getResponse() as { code?: string };
    return r.code ?? '';
  }
  return '';
}

describe('AuthService 单元', () => {
  it('sendCode 调用 otp.generate 并返回 codeSent=true', async () => {
    const { service, otp } = buildService();
    const res = await service.sendCode({ phone: '13800000000' });
    expect(res).toEqual({ codeSent: true });
    expect(otp.generate).toHaveBeenCalled();
  });

  it('verify 正确验证码：签发 access/refresh 并落库 lastLoginAt', async () => {
    const { service, otp, jwt, prisma } = buildService();
    otp.verify.mockReturnValue(true);
    const res = await service.verify({ phone: '13800000000', code: '123456' });
    expect(jwt.sign).toHaveBeenCalledTimes(2);
    expect(res.accessToken).toBe('tok-access');
    expect(res.refreshToken).toBe('tok-refresh');
    expect(res.expiresIn).toBe(900);
    expect(prisma.user.update).toHaveBeenCalled();
  });

  it('verify 错误验证码抛出 AUTH_INVALID_CODE (400)', async () => {
    const { service, otp } = buildService();
    otp.verify.mockReturnValue(false);
    await expect(service.verify({ phone: '13800000000', code: '000000' })).rejects.toMatchObject({
      status: 400,
    });
    try {
      await service.verify({ phone: '13800000000', code: '000000' });
    } catch (e) {
      expect(errCode(e)).toBe('AUTH_INVALID_CODE');
    }
  });

  it('缺少 target 抛出 VALID_MISSING_TARGET', async () => {
    const { service } = buildService();
    let code = '';
    try {
      await service.sendCode({});
    } catch (e) {
      code = errCode(e);
    }
    expect(code).toBe('VALID_MISSING_TARGET');
  });

  it('refresh 合法 refresh token：换发新令牌', async () => {
    const { service, jwt, usersService } = buildService();
    jwt.verifyAsync.mockResolvedValue({ sub: 'u-1', type: 'refresh' });
    usersService.findById.mockResolvedValue(userEntity);
    const res = await service.refresh('valid-refresh');
    expect(res.accessToken).toBe('tok-access');
    expect(res.refreshToken).toBe('tok-refresh');
  });

  it('refresh 非法令牌抛出 AUTH_INVALID_TOKEN (401)', async () => {
    const { service, jwt } = buildService();
    jwt.verifyAsync.mockRejectedValue(new Error('invalid'));
    await expect(service.refresh('bad')).rejects.toBeInstanceOf(UnauthorizedException);
    try {
      await service.refresh('bad');
    } catch (e) {
      expect(errCode(e)).toBe('AUTH_INVALID_TOKEN');
    }
  });

  it('refresh 令牌类型错误（access 当 refresh）抛出 AUTH_INVALID_TOKEN', async () => {
    const { service, jwt } = buildService();
    jwt.verifyAsync.mockResolvedValue({ sub: 'u-1', type: 'access' });
    try {
      await service.refresh('access-token');
    } catch (e) {
      expect(errCode(e)).toBe('AUTH_INVALID_TOKEN');
    }
  });

  it('refresh 用户不存在抛出 AUTH_USER_NOT_FOUND', async () => {
    const { service, jwt, usersService } = buildService();
    jwt.verifyAsync.mockResolvedValue({ sub: 'u-1', type: 'refresh' });
    usersService.findById.mockResolvedValue(null);
    try {
      await service.refresh('valid-refresh');
    } catch (e) {
      expect(errCode(e)).toBe('AUTH_USER_NOT_FOUND');
    }
  });
});
