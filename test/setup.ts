// 全局测试环境初始化（在任何模块 import 之前执行）。
import 'reflect-metadata';

process.env.NODE_ENV = 'test';
// 使用独立的测试库，避免污染开发库 dev.db
process.env.DATABASE_URL = 'file:./test.db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-please-change';
process.env.GLOBAL_PREFIX = process.env.GLOBAL_PREFIX || 'api';
process.env.API_VERSION = process.env.API_VERSION || 'v1';
process.env.OTP_TTL_SECONDS = process.env.OTP_TTL_SECONDS || '300';
process.env.OTP_DEV_PRINT = 'false';
process.env.LLM_DEFAULT_PROVIDER = 'mock';
