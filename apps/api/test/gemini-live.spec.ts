import sharp from 'sharp';
import { GeminiImageProvider } from '../src/ai/gemini-image.provider';
import { ConfigService } from '@nestjs/config';
import { AppEnv } from '../src/config/env';

const key = process.env.GEMINI_API_KEY;
const describeLive = key ? describe : describe.skip;

describeLive('live Gemini image edit', () => {
  it('returns inline image bytes from the configured image model', async () => {
    const config = {
      get: (name: keyof AppEnv) => {
        const values: Record<string, unknown> = {
          GEMINI_API_KEY: key,
          GEMINI_IMAGE_MODEL: process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image',
          GEMINI_TIMEOUT_MS: 120000,
          GEMINI_API_REVISION: '2026-05-20',
        };
        return values[name];
      },
    } as ConfigService<AppEnv, true>;
    const provider = new GeminiImageProvider(config);
    const image = await sharp({
      create: { width: 512, height: 384, channels: 3, background: { r: 210, g: 205, b: 196 } },
    })
      .jpeg()
      .toBuffer();
    const result = await provider.editImage({
      image,
      mimeType: 'image/jpeg',
      prompt: 'Add a simple beige sofa against the far wall. Preserve walls, windows, doors, ceiling, floor, and camera angle.',
      quality: 'STANDARD',
    });
    expect(result.images[0].buffer.length).toBeGreaterThan(100);
    const meta = await sharp(result.images[0].buffer).metadata();
    expect(meta.format).toBeTruthy();
  }, 120000);
});
