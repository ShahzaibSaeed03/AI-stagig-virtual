import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { AiEditInput, AiEditResult, AiImageProvider, AiProviderError } from './ai-image-provider';

export const mockAiControl = {
  mode: 'success' as 'success' | 'fail',
  calls: 0,
};

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

@Injectable()
export class MockAiImageProvider implements AiImageProvider {
  readonly name = 'mock';

  async editImage(input: AiEditInput): Promise<AiEditResult> {
    mockAiControl.calls += 1;
    if (mockAiControl.mode === 'fail') {
      throw new AiProviderError('Mock provider was set to fail this generation.', false, 'MOCK_FAIL');
    }
    if (!input.image.length) {
      throw new AiProviderError('Mock provider received an empty image.', false, 'MOCK_EMPTY');
    }
    const rendered = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 214, g: 196, b: 168 } },
    })
      .jpeg({ quality: 80 })
      .toBuffer();
    return {
      images: [{ buffer: rendered.length ? rendered : PNG, mimeType: 'image/jpeg' }],
      requestId: `mock-${mockAiControl.calls}`,
      inputTokens: 10,
      outputTokens: 20,
    };
  }
}
