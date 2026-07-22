import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { OtpService } from '../../src/auth/otp.service';
import { MockProvider } from '../../src/llm/providers/mock.provider';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';
import { TestOtpService } from './test-otp';
import { FastMockProvider } from './fast-mock';

export interface CreateAppOptions {
  /** 用无延迟的 FastMockProvider 替换真实 MockProvider，加速 SSE 端到端测试。 */
  fastMock?: boolean;
}

/**
 * 构建完整的 AppModule 测试实例（复刻 main.ts 的全局管道/过滤器/拦截器），
 * 仅把 OTP 替换为确定性测试桩。可选替换 MockProvider 以提速。
 */
export async function createTestApp(opts: CreateAppOptions = {}): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OtpService)
    .useValue(new TestOtpService());

  if (opts.fastMock) {
    builder.overrideProvider(MockProvider).useValue(new FastMockProvider());
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();

  // 复刻 main.ts：全局前缀 / 全局管道 / 过滤器 / 拦截器
  const globalPrefix = process.env.GLOBAL_PREFIX ?? 'api';
  app.setGlobalPrefix(globalPrefix);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  await app.init();
  return app;
}
