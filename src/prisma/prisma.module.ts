import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** 全局 PrismaModule：提供并导出 PrismaService。 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
