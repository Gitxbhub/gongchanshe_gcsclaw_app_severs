import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { User, AccountLink } from '@prisma/client';
import { UserEntity } from './user.entity';
import { ProviderProfile } from '../auth/strategies/third-party.verifier';

/** 已绑定的第三方账号信息（/auth/linked 返回）。 */
export interface LinkedProvider {
  provider: string;
  providerUserId: string;
  createdAt: string;
}

/** 第三方登录命中/新建结果。 */
export interface FindOrCreateResult {
  user: UserEntity;
  isNew: boolean;
}

/**
 * 用户服务：按 target 查找/创建、按 id 查询、列出可用模型，
 * 以及 [增量 R11] 第三方绑定关系（findByProvider / findOrCreateByProvider /
 * bindProvider / unbindProvider / listLinked / countLoginMethods）。
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** 根据 target（phone:xxx / email:xxx）查找用户，不存在则创建。 */
  async findOrCreateByTarget(target: string): Promise<UserEntity> {
    const isPhone = target.startsWith('phone:');
    const value = target.slice(target.indexOf(':') + 1);
    let user = isPhone
      ? await this.prisma.user.findUnique({ where: { phone: value } })
      : await this.prisma.user.findUnique({ where: { email: value } });

    if (!user) {
      user = await this.prisma.user.create({
        data: isPhone ? { phone: value, status: 'active' } : { email: value, status: 'active' },
      });
    }
    return UserEntity.fromPrisma(user);
  }

  async findById(id: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? UserEntity.fromPrisma(user) : null;
  }

  async setDefaultModel(userId: string, modelId: string): Promise<UserEntity> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { defaultModelId: modelId },
    });
    return UserEntity.fromPrisma(user);
  }

  /** 列出启用的模型供应商（供前端设置页选择默认模型）。 */
  async listModelProviders(): Promise<
    Array<{ id: string; displayName: string; type: string; supportsStreaming: boolean }>
  > {
    const providers = await this.prisma.modelProvider.findMany({
      where: { isEnabled: true },
      select: { id: true, displayName: true, type: true, supportsStreaming: true },
    });
    return providers;
  }

  // ---------------- 增量 R11：第三方绑定关系 ----------------

  /** 按 (provider, providerUserId) 唯一约束查找已绑定用户。 */
  async findByProvider(provider: string, providerUserId: string): Promise<UserEntity | null> {
    const link = await this.prisma.accountLink.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
      include: { user: true },
    });
    return link ? UserEntity.fromPrisma(link.user) : null;
  }

  /**
   * 第三方首次登录：命中则返回已有用户(isNew=false)；
   * 未命中则新建 User + AccountLink(isNew=true)。自动建号时写入第三方资料。
   */
  async findOrCreateByProvider(
    provider: string,
    providerUserId: string,
    profile?: ProviderProfile,
  ): Promise<FindOrCreateResult> {
    const existing = await this.findByProvider(provider, providerUserId);
    if (existing) {
      return { user: existing, isNew: false };
    }
    const created = await this.prisma.user.create({
      data: {
        status: 'active',
        avatarUrl: profile?.avatarUrl ?? null,
        displayName: profile?.displayName ?? null,
        accountLinks: { create: { provider, providerUserId } },
      },
    });
    return { user: UserEntity.fromPrisma(created), isNew: true };
  }

  /**
   * 绑定第三方到当前用户。
   * - 同 provider 已绑 → AUTH_ALREADY_BOUND
   * - 该 providerUserId 已被其他用户占用 → AUTH_PROVIDER_USER_CONFLICT
   */
  async bindProvider(userId: string, provider: string, providerUserId: string): Promise<LinkedProvider> {
    const already = await this.prisma.accountLink.findFirst({ where: { userId, provider } });
    if (already) {
      throw new HttpException(
        { code: 'AUTH_ALREADY_BOUND', message: '该第三方账号已绑定' },
        HttpStatus.CONFLICT,
      );
    }
    const conflict = await this.prisma.accountLink.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
    });
    if (conflict) {
      throw new HttpException(
        { code: 'AUTH_PROVIDER_USER_CONFLICT', message: '该第三方账号已被其他用户绑定' },
        HttpStatus.CONFLICT,
      );
    }
    const link = await this.prisma.accountLink.create({
      data: { userId, provider, providerUserId },
    });
    return this.toLinked(link);
  }

  /**
   * 解绑第三方。兜底保护：解绑后账号无任何有效登录方式时抛
   * AUTH_CANNOT_UNBIND_LAST（不执行删除）。
   */
  async unbindProvider(userId: string, provider: string): Promise<void> {
    const methods = await this.countLoginMethods(userId);
    if (methods <= 1) {
      throw new HttpException(
        { code: 'AUTH_CANNOT_UNBIND_LAST', message: '不能解绑最后一个有效登录方式' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const link = await this.prisma.accountLink.findFirst({ where: { userId, provider } });
    if (link) {
      await this.prisma.accountLink.delete({ where: { id: link.id } });
    }
  }

  /** 当前用户已绑定的第三方账号列表。 */
  async listLinked(userId: string): Promise<LinkedProvider[]> {
    const links = await this.prisma.accountLink.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return links.map((l) => this.toLinked(l));
  }

  /**
   * 计算账号的有效登录方式数量：
   * phone(1/0) + email(1/0) + accountLinks 数量。
   */
  async countLoginMethods(userId: string): Promise<number> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { accountLinks: true },
    });
    if (!user) {
      throw new NotFoundException({ code: 'AUTH_USER_NOT_FOUND', message: '用户不存在' });
    }
    const byPhone = user.phone ? 1 : 0;
    const byEmail = user.email ? 1 : 0;
    return byPhone + byEmail + user.accountLinks.length;
  }

  private toLinked(link: AccountLink): LinkedProvider {
    return {
      provider: link.provider,
      providerUserId: link.providerUserId,
      createdAt: link.createdAt.toISOString(),
    };
  }
}
