import { Injectable } from '@nestjs/common';
import { Observable, concatMap, from, of, delay } from 'rxjs';
import { IModelProvider, ModelProviderOptions } from '../provider.interface';

/**
 * Mock 供应商：本地逐字回显，无需任何 Key，用于联调与离线演示。
 * 每次回答基于最后一条 user 消息做回声。
 */
@Injectable()
export class MockProvider implements IModelProvider {
  readonly id = 'mock';
  readonly type = 'mock' as const;
  readonly displayName = 'Mock（本地回显）';
  readonly supportsStreaming = true;

  stream(options: ModelProviderOptions): Observable<string> {
    const lastUser = [...options.messages].reverse().find((m) => m.role === 'user');
    const prompt = lastUser?.content ?? '';
    const answer =
      `【Mock 回复】你说了：「${prompt}」。\n` +
      `这是一段用于本地联调的模拟流式回答，逐字返回以验证 SSE 链路是否通畅。` +
      `当前服务器时间：${new Date().toISOString()}。`;
    const chars = Array.from(answer);
    return from(chars).pipe(
      concatMap((ch) => of(ch).pipe(delay(18))),
    );
  }
}
