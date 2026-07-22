import { PrismaClient } from '@prisma/client';

/** 测试用 Prisma 客户端（与 AppModule 内 PrismaService 共用 test.db）。 */
export const testPrisma = new PrismaClient();

/** 清空所有业务表，保证用例间隔离。 */
export async function cleanDb(): Promise<void> {
  // 顺序需遵循外键依赖：子表先删
  await testPrisma.message.deleteMany();
  await testPrisma.conversation.deleteMany();
  // [增量 R11] AccountLink 引用 User（onDelete: Cascade），显式先删保证隔离
  await testPrisma.accountLink.deleteMany();
  await testPrisma.user.deleteMany();
  await testPrisma.modelProvider.deleteMany();
}

/** 注入模型供应商种子数据（/models 接口依赖）。 */
export async function seedModelProviders(): Promise<void> {
  await testPrisma.modelProvider.createMany({
    data: [
      {
        id: 'mock',
        displayName: 'Mock（本地回显）',
        type: 'mock',
        baseUrl: '',
        isEnabled: true,
        supportsStreaming: true,
      },
      {
        id: 'openai-compatible',
        displayName: 'OpenAI 兼容',
        type: 'openai-compatible',
        baseUrl: 'https://api.openai.com/v1',
        isEnabled: true,
        supportsStreaming: true,
      },
    ],
  });
}
