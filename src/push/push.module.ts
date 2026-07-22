import { Module } from '@nestjs/common';
import { PushService } from './push.interface';
import { NoopPushService } from './noop.push.service';

@Module({
  providers: [{ provide: PushService, useClass: NoopPushService }],
  exports: [PushService],
})
export class PushModule {}
