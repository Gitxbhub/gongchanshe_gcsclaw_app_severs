import { Injectable } from '@nestjs/common';

/**
 * 测试专用 OTP 服务：固定验证码 '123456'，确定性、无控制台噪音。
 * 用于在不解析控制台输出的情况下，稳定覆盖「正确验证码 / 错误验证码」两条分支。
 */
@Injectable()
export class TestOtpService {
  readonly fixedCode = '123456';

  generate(_target: string): string {
    return this.fixedCode;
  }

  verify(_target: string, code: string): boolean {
    return code === this.fixedCode;
  }
}
