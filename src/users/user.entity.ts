import { User, AccountLink } from '@prisma/client';

/**
 * User 对外实体（序列化给前端），日期统一 ISO 8601 UTC 字符串。
 * [增量 R11] 新增 avatarUrl / displayName，以及可选的第三方绑定关系 accountLinks。
 */
export class UserEntity {
  public readonly id: string;
  public readonly phone: string | null;
  public readonly email: string | null;
  public readonly status: string;
  public readonly defaultModelId: string | null;
  public readonly avatarUrl: string | null;
  public readonly displayName: string | null;
  public readonly createdAt: string;
  public readonly updatedAt: string;
  public readonly lastLoginAt: string | null;
  public readonly accountLinks?: Array<{ provider: string; providerUserId: string }>;

  constructor(partial: Partial<UserEntity>) {
    this.id = partial.id as string;
    this.phone = partial.phone ?? null;
    this.email = partial.email ?? null;
    this.status = partial.status as string;
    this.defaultModelId = partial.defaultModelId ?? null;
    this.avatarUrl = partial.avatarUrl ?? null;
    this.displayName = partial.displayName ?? null;
    this.createdAt = partial.createdAt as string;
    this.updatedAt = partial.updatedAt as string;
    this.lastLoginAt = partial.lastLoginAt ?? null;
    this.accountLinks = partial.accountLinks;
  }

  static fromPrisma(user: User & { accountLinks?: AccountLink[] }): UserEntity {
    return new UserEntity({
      id: user.id,
      phone: user.phone,
      email: user.email,
      status: user.status,
      defaultModelId: user.defaultModelId,
      avatarUrl: user.avatarUrl ?? null,
      displayName: user.displayName ?? null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      accountLinks: user.accountLinks?.map((l) => ({
        provider: l.provider,
        providerUserId: l.providerUserId,
      })),
    });
  }
}
