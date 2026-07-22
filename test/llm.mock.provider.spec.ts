import { firstValueFrom, toArray } from 'rxjs';
import { MockProvider } from '../src/llm/providers/mock.provider';
import { LlmService } from '../src/llm/llm.service';
import { MockProvider as RealMock } from '../src/llm/providers/mock.provider';
import { OpenAICompatibleProvider } from '../src/llm/providers/openai-compatible.provider';

/**
 * MockProvider 行为：逐字回显最后一条 user 消息，含标识前缀。
 * LlmService 路由：defaultProviderId=mock、未知供应商抛 CHAT_PROVIDER_NOT_FOUND。
 */
describe('LLM MockProvider / LlmService', () => {
  it('MockProvider 逐字流式回显 user 内容', async () => {
    const provider = new RealMock();
    const out = await firstValueFrom(provider.stream({ messages: [{ role: 'user', content: 'Ping' }] }).pipe(toArray()));
    const text = out.join('');
    expect(text).toContain('Ping');
    expect(text).toContain('【Mock 回复】');
    // 逐字：每个元素应为单字符
    expect(out.every((c) => c.length === 1)).toBe(true);
  }, 8000);

  it('MockProvider 无 user 消息时仍输出固定前缀', async () => {
    const provider = new RealMock();
    const out = await firstValueFrom(provider.stream({ messages: [{ role: 'assistant', content: 'hi' }] }).pipe(toArray()));
    expect(out.join('')).toContain('【Mock 回复】');
  }, 8000);

  it('LlmService 默认供应商为 mock', () => {
    const svc = new LlmService(new RealMock(), {} as OpenAICompatibleProvider);
    expect(svc.defaultProviderId).toBe('mock');
  });

  it('LlmService 解析到 mock 供应商', () => {
    const mock = new RealMock();
    const svc = new LlmService(mock, {} as OpenAICompatibleProvider);
    expect(svc.getProvider('mock')).toBe(mock);
  });

  it('LlmService 未知供应商抛 CHAT_PROVIDER_NOT_FOUND', () => {
    const svc = new LlmService(new RealMock(), {} as OpenAICompatibleProvider);
    let code = '';
    try {
      svc.getProvider('does-not-exist');
    } catch (e) {
      code = (e as { getResponse: () => { code: string } }).getResponse().code;
    }
    expect(code).toBe('CHAT_PROVIDER_NOT_FOUND');
  });
});
