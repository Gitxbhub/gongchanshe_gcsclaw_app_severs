import { Injectable } from '@nestjs/common';
import { Observable, from } from 'rxjs';
import { IModelProvider, ModelProviderOptions } from '../../src/llm/provider.interface';

/**
 * 快速 Mock 供应商（测试专用）：去除逐字延迟，立即回显，
 * 用于让 SSE 端到端测试在亚秒级完成，同时仍走真实的 ChatService/ChatController SSE 链路。
 */
@Injectable()
export class FastMockProvider implements IModelProvider {
  readonly id = 'mock';
  readonly type = 'mock' as const;
  readonly displayName = 'Mock（测试快速回显）';
  readonly supportsStreaming = true;

  stream(options: ModelProviderOptions): Observable<string> {
    const lastUser = [...options.messages].reverse().find((m) => m.role === 'user');
    const prompt = lastUser?.content ?? '';
    const answer = `【Mock 回复】你说了：「${prompt}」。这是测试快速回显，用于验证 SSE 帧格式与存储落地。`;
    return from(Array.from(answer));
  }
}
