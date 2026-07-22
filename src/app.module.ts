import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configModuleOptions } from './config/env.config';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health.controller';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { LlmModule } from './llm/llm.module';
import { ChatModule } from './chat/chat.module';
import { ConversationsModule } from './conversations/conversations.module';
import { PushModule } from './push/push.module';

/**
 * 根模块：聚合所有业务模块。
 * ConfigModule 全局化（isGlobal），其余模块无需重复 import 即可注入 ConfigService。
 */
@Module({
  imports: [
    ConfigModule.forRoot(configModuleOptions),
    PrismaModule,
    AuthModule,
    UsersModule,
    LlmModule,
    ChatModule,
    ConversationsModule,
    PushModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
