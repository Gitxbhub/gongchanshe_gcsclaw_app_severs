import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable } from 'rxjs';
import { Readable } from 'stream';
import axios from 'axios';
import { IModelProvider, ModelProviderOptions } from '../provider.interface';

/**
 * OpenAI 兼容供应商：对接任何遵循 /chat/completions（SSE 流）的端点，
 * 如 OpenAI / DeepSeek / Moonshot 等。Key 仅服务端使用。
 */
@Injectable()
export class OpenAICompatibleProvider implements IModelProvider {
  readonly id = 'openai-compatible';
  readonly type = 'openai-compatible' as const;
  readonly displayName = 'OpenAI 兼容';
  readonly supportsStreaming = true;

  constructor(private readonly config: ConfigService) {}

  stream(options: ModelProviderOptions): Observable<string> {
    const baseUrl = options.baseUrl ?? this.config.get<string>('LLM_BASE_URL') ?? '';
    const apiKey = options.apiKey ?? this.config.get<string>('LLM_API_KEY') ?? '';
    const model = options.model ?? this.config.get<string>('LLM_MODEL') ?? 'gpt-3.5-turbo';
    const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;

    return new Observable<string>((subscriber) => {
      const controller = new AbortController();
      let closed = false;

      (async () => {
        try {
          const resp = await axios.post(
            url,
            {
              model,
              messages: options.messages,
              stream: true,
              temperature: options.temperature ?? 0.7,
              max_tokens: options.maxTokens,
            },
            {
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
              },
              responseType: 'stream',
              signal: controller.signal,
            },
          );

          const stream = resp.data as Readable;
          let buffer = '';

          stream.on('data', (chunk: Buffer) => {
            if (closed) {
              return;
            }
            buffer += chunk.toString('utf-8');
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const raw of lines) {
              const line = raw.trim();
              if (!line.startsWith('data:')) {
                continue;
              }
              const data = line.slice(5).trim();
              if (data === '[DONE]') {
                continue;
              }
              try {
                const json = JSON.parse(data);
                const delta = json?.choices?.[0]?.delta?.content;
                if (delta) {
                  subscriber.next(delta as string);
                }
              } catch {
                // 忽略无法解析的探针行
              }
            }
          });

          stream.on('end', () => {
            if (!closed) {
              subscriber.complete();
            }
          });
          stream.on('error', (err: Error) => {
            if (!closed) {
              subscriber.error(err);
            }
          });
        } catch (err) {
          if (!closed) {
            subscriber.error(err);
          }
        }
      })();

      return () => {
        closed = true;
        controller.abort();
      };
    });
  }
}
