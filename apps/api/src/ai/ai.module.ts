import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppEnv } from '../config/env';
import { AI_IMAGE_PROVIDER, AiImageProvider } from './ai-image-provider';
import { GeminiImageProvider } from './gemini-image.provider';
import { MockAiImageProvider } from './mock-ai.provider';

@Module({
  providers: [
    GeminiImageProvider,
    MockAiImageProvider,
    {
      provide: AI_IMAGE_PROVIDER,
      inject: [ConfigService, GeminiImageProvider, MockAiImageProvider],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        gemini: GeminiImageProvider,
        mock: MockAiImageProvider,
      ): AiImageProvider => {
        const nodeEnv = config.get('NODE_ENV', { infer: true });
        if (nodeEnv === 'test') return mock;
        if (process.env.AI_PROVIDER === 'mock') {
          throw new Error(
            'AI_PROVIDER=mock is refused outside NODE_ENV=test so mock images are never presented as Gemini output.',
          );
        }
        return gemini;
      },
    },
  ],
  exports: [AI_IMAGE_PROVIDER],
})
export class AiModule {}
