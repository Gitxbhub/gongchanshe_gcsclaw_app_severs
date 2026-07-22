import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorBody {
  code: string;
  message: string;
  data: unknown;
}

/**
 * 全局异常过滤器：无论何种异常都返回统一结构 { code, data, message }。
 * - code：业务错误码（带前缀 AUTH_/CONV_/CHAT_/SYS_/VALID_），非 0。
 * - data：错误详情（可为 null）。
 * - message：可读错误信息。
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    const body: ErrorBody = {
      code: 'SYS_INTERNAL',
      message: '服务器内部错误',
      data: null,
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        body.code = this.prefixByStatus(status);
        body.message = res;
      } else if (res && typeof res === 'object') {
        const r = res as Record<string, unknown>;
        body.code = (r.code as string) ?? this.prefixByStatus(status);
        body.message = (r.message as string) ?? exception.message;
        body.data = r.data ?? r.details ?? null;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      body.code = 'SYS_INTERNAL';
      body.message = exception.message;
    } else {
      this.logger.error('Unknown exception', JSON.stringify(exception));
    }

    response.status(status).json(body);
  }

  /** 根据 HTTP 状态推断默认业务错误码前缀。 */
  private prefixByStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALID_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'AUTH_UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'AUTH_FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'SYS_NOT_FOUND';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMIT';
      default:
        return 'SYS_ERROR';
    }
  }
}
