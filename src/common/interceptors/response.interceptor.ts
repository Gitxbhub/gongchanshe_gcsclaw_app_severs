import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Request } from 'express';
import { ApiResponse } from '../dto/response.dto';

/**
 * 响应拦截器：把控制器返回的原始数据统一包裹为 { code: 0, data, message }。
 * 跳过 SSE 流式接口（/chat/stream），避免破坏 text/event-stream 帧格式。
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const request = context.switchToHttp().getRequest<Request>();
    const path: string = (request.path as string) ?? (request.url as string) ?? '';

    // SSE 接口直接透传（已在 controller 内手动写入 text/event-stream）。
    if (path.includes('/chat/stream')) {
      return next.handle() as unknown as Observable<ApiResponse<T>>;
    }

    return next.handle().pipe(
      map((data: T) => {
        // 若已经是 ApiResponse（极少数场景），避免重复包裹。
        if (
          data &&
          typeof data === 'object' &&
          'code' in (data as Record<string, unknown>) &&
          'data' in (data as Record<string, unknown>) &&
          'message' in (data as Record<string, unknown>)
        ) {
          return data as unknown as ApiResponse<T>;
        }
        return new ApiResponse<T>(data);
      }),
    );
  }
}
