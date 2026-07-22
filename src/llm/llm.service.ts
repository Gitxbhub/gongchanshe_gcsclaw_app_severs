import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { IModelProvider, ModelProviderOptions } from './provider.interface';
import { MockProvider } from './providers/mock.provider';
import { OpenAICompatibleProvider } from './providers/openai-compatible.provider';

/**
 * LLM 网关：维护供应商注册表，按 id 路由到具体 Provider。
 * 默认 Provider 由环境变量 LLM_DEFAULT_PROVIDER 决定。
 */
@Injectable()
export class LlmService {
  private readonly providers = new Map<string, IModelProvider>();

  constructor(
    private readonly mockProvider: MockProvider,
    private readonly openaiProvider: OpenAICompatibleProvider,
  ) {
    this.register(mockProvider);
    this.register(openaiProvider);
  }

  register(provider: IModelProvider): void {
    this.providers.set(provider.id, provider);
  }

  get defaultProviderId(): string {
    return process.env.LLM_DEFAULT_PROVIDER ?? 'mock';
  }

  getProvider(id?: string): IModelProvider {
    const providerId = id && id.length > 0 ? id : this.defaultProviderId;
    const provider = this.providers.get(providerId);
    if (!provider) {
      throw new HttpException(
        { code: 'CHAT_PROVIDER_NOT_FOUND', message: `模型供应商不存在: ${providerId}` },
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!provider.supportsStreaming) {
      throw new HttpException(
        { code: 'CHAT_PROVIDER_NO_STREAM', message: '该供应商不支持流式输出' },
        HttpStatus.BAD_REQUEST,
      );
    }
    return provider;
  }

  stream(providerId: string | undefined, options: ModelProviderOptions) {
    return this.getProvider(providerId).stream(options);
  }
}
