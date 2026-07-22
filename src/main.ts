import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

/**
 * 应用启动入口：
 * - 全局前缀 /api
 * - 全局校验管道（class-validator）
 * - 全局异常过滤器（统一 {code,data,message}）
 * - 全局响应拦截器（成功响应包裹为 {code:0,data,message}）
 * - CORS
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  const globalPrefix = configService.get<string>('GLOBAL_PREFIX') ?? 'api';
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

  const corsOrigin = configService.get<string>('CORS_ORIGIN') ?? '*';
  app.enableCors({ origin: corsOrigin === '*' ? true : corsOrigin.split(',').map((o) => o.trim()) });

  const port = configService.get<number>('PORT') ?? 3000;
  await app.listen(port);
  new Logger('Bootstrap').log(`GCSClaw server running on http://localhost:${port}/${globalPrefix}`);
  new Logger('Bootstrap').log(`Health check: http://localhost:${port}/${globalPrefix}/health`);
}

bootstrap();
