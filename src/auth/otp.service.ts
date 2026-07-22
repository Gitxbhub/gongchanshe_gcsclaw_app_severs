import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface OtpRecord {
  code: string;
  expiresAt: number;
}

/**
 * OTP 验证码服务（MVP：内存存储，dev 控制台打印）。
 * 生产环境应替换为短信 / 邮件服务（见文档 P1）。
 */
@Injectable()
export class OtpService {
  private readonly store = new Map<string, OtpRecord>();

  constructor(private readonly config: ConfigService) {}

  /** 生成验证码并打印到控制台（dev）。返回验证码（仅供测试用，生产不可返回）。 */
  generate(target: string): string {
    const ttl = this.config.get<number>('OTP_TTL_SECONDS') ?? 300;
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    this.store.set(target, { code, expiresAt: Date.now() + ttl * 1000 });
    if (this.config.get<boolean>('OTP_DEV_PRINT') ?? true) {
      // eslint-disable-next-line no-console
      console.log(`[OTP] target=${target} code=${code}（dev 模式，生产请接入短信/邮件）`);
    }
    return code;
  }

  /** 校验验证码，成功即销毁（一次性）。 */
  verify(target: string, code: string): boolean {
    const rec = this.store.get(target);
    if (!rec) {
      return false;
    }
    if (rec.expiresAt < Date.now()) {
      this.store.delete(target);
      return false;
    }
    if (rec.code !== code) {
      return false;
    }
    this.store.delete(target);
    return true;
  }
}
