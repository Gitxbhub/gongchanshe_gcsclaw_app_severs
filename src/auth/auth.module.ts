import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { UsersModule } from '../users/users.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { OtpService } from './otp.service';
import { JwtStrategy } from './jwt.strategy';
import { ThirdPartyRegistry } from './strategies/third-party.registry';
import { DevMockProvider } from './strategies/providers/dev-mock.provider';
import { WechatProvider } from './strategies/providers/wechat.provider';
import { AppleProvider } from './strategies/providers/apple.provider';
import { GoogleProvider } from './strategies/providers/google.provider';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    UsersModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN') },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    JwtStrategy,
    // [增量 R11] 第三方校验器注册表 + 各 provider 实现
    ThirdPartyRegistry,
    DevMockProvider,
    WechatProvider,
    AppleProvider,
    GoogleProvider,
  ],
  exports: [AuthService],
})
export class AuthModule {}
