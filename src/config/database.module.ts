import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';

/**
 * 数据库模块：对外导出 PrismaModule，供各业务模块注入 PrismaService。
 * 单独抽出以便后续接入读写分离 / 多数据源时只改此处。
 */
@Module({
  imports: [PrismaModule],
  exports: [PrismaModule],
})
export class DatabaseModule {}
