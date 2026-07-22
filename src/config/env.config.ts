import * as Joi from 'joi';

/**
 * 应用环境变量类型（读取后可在代码内使用强类型）。
 */
export interface AppEnv {
  port: number;
  globalPrefix: string;
  apiVersion: string;
  corsOrigin: string;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresIn: string;
  llmDefaultProvider: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  otpTtlSeconds: number;
  otpDevPrint: boolean;
}

/** Joi 校验 Schema：启动即校验，缺关键变量直接报错退出。 */
export const validationSchema = Joi.object({
  PORT: Joi.number().default(3000),
  GLOBAL_PREFIX: Joi.string().default('api'),
  API_VERSION: Joi.string().default('v1'),
  CORS_ORIGIN: Joi.string().default('*'),
  DATABASE_URL: Joi.string().required(),
  JWT_SECRET: Joi.string().required(),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('30d'),
  LLM_DEFAULT_PROVIDER: Joi.string().default('mock'),
  LLM_API_KEY: Joi.string().allow('').default(''),
  LLM_BASE_URL: Joi.string().default('https://api.openai.com/v1'),
  LLM_MODEL: Joi.string().default('gpt-3.5-turbo'),
  OTP_TTL_SECONDS: Joi.number().default(300),
  OTP_DEV_PRINT: Joi.boolean().default(true),
});

/** 传给 ConfigModule.forRoot 的配置。 */
export const configModuleOptions = {
  isGlobal: true,
  validationSchema,
  validationOptions: {
    allowUnknown: true,
    abortEarly: false,
  },
  envFilePath: ['.env', '.env.local', '.env.example'],
};
