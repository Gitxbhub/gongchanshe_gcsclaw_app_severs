import { Observable } from 'rxjs';

export type ModelRole = 'system' | 'user' | 'assistant';

export interface LlmChatMessage {
  role: ModelRole;
  content: string;
}

export interface ModelProviderOptions {
  messages: LlmChatMessage[];
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

/**
 * 模型供应商抽象接口（Adapter）。新增供应商只需实现本接口并在 LlmModule 注册。
 * stream 返回逐 token 的字符串流（Observable<string>）。
 */
export interface IModelProvider {
  readonly id: string;
  readonly type: 'openai-compatible' | 'mock';
  readonly displayName: string;
  readonly supportsStreaming: boolean;
  stream(options: ModelProviderOptions): Observable<string>;
}
