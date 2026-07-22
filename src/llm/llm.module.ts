import { Module } from '@nestjs/common';
import { LlmService } from './llm.service';
import { MockProvider } from './providers/mock.provider';
import { OpenAICompatibleProvider } from './providers/openai-compatible.provider';

@Module({
  providers: [LlmService, MockProvider, OpenAICompatibleProvider],
  exports: [LlmService],
})
export class LlmModule {}
