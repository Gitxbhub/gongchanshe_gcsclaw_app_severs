/* Jest 配置（QA 测试专用，不改动业务代码）。
 * - 仅运行 test/ 下的 *.spec.ts
 * - 使用 ts-jest 即时编译（isolatedModules 提速，不阻塞于类型错误）
 * - 测试库使用独立 SQLite 文件 prisma/test.db（与开发 dev.db 隔离）
 */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json', 'node'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'test/tsconfig.test.json' }],
  },
  setupFiles: ['<rootDir>/test/setup.ts'],
  testTimeout: 30000,
  verbose: true,
};
