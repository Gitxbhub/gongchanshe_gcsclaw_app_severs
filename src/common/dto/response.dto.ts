/**
 * 统一响应包装：{ code, data, message }
 * - 成功：code = 0，data 为业务数据，message = 'ok'
 * - 错误：由 HttpExceptionFilter 生成，code 为业务错误码（如 AUTH_INVALID_CODE），data 为详情，message 为可读信息
 */
export class ApiResponse<T> {
  public readonly code: number;
  public readonly data: T;
  public readonly message: string;

  constructor(data: T, message = 'ok', code = 0) {
    this.code = code;
    this.data = data;
    this.message = message;
  }
}

/** 业务错误码前缀定义（与文档第 7 节一致）。 */
export const ErrorCode = {
  AUTH: 'AUTH',
  CONV: 'CONV',
  CHAT: 'CHAT',
  SYS: 'SYS',
  VALID: 'VALID',
} as const;
