import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * 种子：写入默认模型供应商（mock + openai-compatible）。
 * 与 src/llm/llm.service.ts 中注册的 Provider 实现保持一致。
 */
async function main(): Promise<void> {
  await prisma.modelProvider.upsert({
    where: { id: 'mock' },
    update: {
      displayName: 'Mock（本地回显）',
      type: 'mock',
      baseUrl: '',
      isEnabled: true,
      supportsStreaming: true,
    },
    create: {
      id: 'mock',
      displayName: 'Mock（本地回显）',
      type: 'mock',
      baseUrl: '',
      isEnabled: true,
      supportsStreaming: true,
    },
  });

  await prisma.modelProvider.upsert({
    where: { id: 'openai-compatible' },
    update: {
      displayName: 'OpenAI 兼容',
      type: 'openai-compatible',
      baseUrl: process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1',
      isEnabled: true,
      supportsStreaming: true,
    },
    create: {
      id: 'openai-compatible',
      displayName: 'OpenAI 兼容',
      type: 'openai-compatible',
      baseUrl: process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1',
      isEnabled: true,
      supportsStreaming: true,
    },
  });

  // eslint-disable-next-line no-console
  console.log('[seed] ModelProvider 种子已写入：mock, openai-compatible');
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
