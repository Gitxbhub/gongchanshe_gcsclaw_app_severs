import { Injectable } from '@nestjs/common';
import { PushService } from './push.interface';

/**
 * 推送 Noop 实现：MVP 阶段不接真实推送。
 * 生产环境替换为 APNs / FCM 实现，并在 PushModule 中切换 provider。
 */
@Injectable()
export class NoopPushService implements PushService {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async send(_userId: string, _title: string, _body: string): Promise<void> {
    // intentionally no-op for MVP
  }
}
