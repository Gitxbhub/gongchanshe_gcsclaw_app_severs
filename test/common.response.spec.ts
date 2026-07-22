import { HttpException, HttpStatus, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { of, isObservable, lastValueFrom } from 'rxjs';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/**
 * 统一响应 {code,data,message} 与错误码前缀验证（不依赖 HTTP 服务器，纯逻辑）。
 */
describe('Common: 统一响应与错误码', () => {
  describe('ResponseInterceptor', () => {
    it('普通接口把数据包裹为 {code:0,data,message:"ok"}', async () => {
      const interceptor = new ResponseInterceptor();
      const ctx = { switchToHttp: () => ({ getRequest: () => ({ path: '/api/v1/me' }) }) } as any;
      const next = { handle: () => of({ id: 'u1', name: 'a' }) } as any;

      const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as any;
      expect(result.code).toBe(0);
      expect(result.message).toBe('ok');
      expect(result.data).toEqual({ id: 'u1', name: 'a' });
    });

    it('已是 ApiResponse 结构时不重复包裹', async () => {
      const interceptor = new ResponseInterceptor();
      const ctx = { switchToHttp: () => ({ getRequest: () => ({ path: '/api/v1/me' }) }) } as any;
      const already = { code: 0, data: { x: 1 }, message: 'ok' };
      const next = { handle: () => of(already) } as any;
      const result = await lastValueFrom(interceptor.intercept(ctx, next));
      expect(result).toBe(already);
    });

    it('SSE 接口（/chat/stream）透传原始流，不包裹', () => {
      const interceptor = new ResponseInterceptor();
      const ctx = { switchToHttp: () => ({ getRequest: () => ({ path: '/api/v1/chat/stream' }) }) } as any;
      const next = { handle: () => of('raw-sse') } as any;
      const result = interceptor.intercept(ctx, next);
      expect(isObservable(result)).toBe(true);
      // 透传，不被包裹成 ApiResponse
      return lastValueFrom(result).then((v) => expect(v).toBe('raw-sse'));
    });
  });

  describe('HttpExceptionFilter', () => {
    function makeHost() {
      const captured: { status?: number; body?: unknown } = {};
      const res: any = {
        status: (s: number) => {
          captured.status = s;
          return res;
        },
        json: (b: unknown) => {
          captured.body = b;
          return res;
        },
      };
      const host = { switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({}) }) } as any;
      return { host, captured };
    }

    it('业务异常透传 {code,message,data}', () => {
      const filter = new HttpExceptionFilter();
      const { host, captured } = makeHost();
      filter.catch(new HttpException({ code: 'AUTH_INVALID_CODE', message: '验证码错误' }, 400), host);
      expect(captured.status).toBe(400);
      expect((captured.body as any).code).toBe('AUTH_INVALID_CODE');
      expect((captured.body as any).message).toBe('验证码错误');
      expect((captured.body as any).data).toBeNull();
    });

    it('401 缺 code 时默认前缀 AUTH_UNAUTHORIZED', () => {
      const filter = new HttpExceptionFilter();
      const { host, captured } = makeHost();
      filter.catch(new UnauthorizedException('请先登录'), host);
      expect(captured.status).toBe(401);
      expect((captured.body as any).code).toBe('AUTH_UNAUTHORIZED');
      expect((captured.body as any).message).toBe('请先登录');
    });

    it('404 缺 code 时默认前缀 SYS_NOT_FOUND', () => {
      const filter = new HttpExceptionFilter();
      const { host, captured } = makeHost();
      filter.catch(new NotFoundException('not found'), host);
      expect(captured.status).toBe(404);
      expect((captured.body as any).code).toBe('SYS_NOT_FOUND');
    });

    it('非 HttpException 错误返回 SYS_INTERNAL', () => {
      const filter = new HttpExceptionFilter();
      const { host, captured } = makeHost();
      filter.catch(new Error('boom'), host);
      expect(captured.status).toBe(500);
      expect((captured.body as any).code).toBe('SYS_INTERNAL');
    });

    it('BAD_REQUEST 默认前缀 VALID_ERROR', () => {
      const filter = new HttpExceptionFilter();
      const { host, captured } = makeHost();
      filter.catch(new HttpException('参数错误', HttpStatus.BAD_REQUEST), host);
      expect((captured.body as any).code).toBe('VALID_ERROR');
    });
  });
});
