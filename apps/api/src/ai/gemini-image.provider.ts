import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppEnv } from '../config/env';
import { AiEditInput, AiEditResult, AiImageProvider, AiProviderError } from './ai-image-provider';
import { assertImageModel, DOCUMENTED_IMAGE_MODELS } from './image-models';
import { buildGeminiInteractionRequest } from './gemini-request';
import { extractInlineImages } from './gemini-response';
import { qualityToImageSize } from './staging-prompt';

@Injectable()
export class GeminiImageProvider implements AiImageProvider {
  readonly name = 'gemini';
  private readonly logger = new Logger(GeminiImageProvider.name);
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly apiRevision: string;

  constructor(config: ConfigService<AppEnv, true>) {
    this.apiKey = config.get('GEMINI_API_KEY', { infer: true }) ?? '';
    this.model = assertImageModel(config.get('GEMINI_IMAGE_MODEL', { infer: true }));
    this.timeoutMs = config.get('GEMINI_TIMEOUT_MS', { infer: true });
    this.apiRevision = config.get('GEMINI_API_REVISION', { infer: true });
  }

  async editImage(input: AiEditInput): Promise<AiEditResult> {
    if (!this.apiKey) {
      throw new AiProviderError(
        'GEMINI_API_KEY is not set. Add it to apps/api/.env on the server. The mobile app must not receive this key.',
        false,
        'GEMINI_NOT_CONFIGURED',
      );
    }
    const model = assertImageModel(this.model);
    const body = buildGeminiInteractionRequest({
      model,
      prompt: input.prompt,
      image: input.image,
      mimeType: input.mimeType,
      imageSize: qualityToImageSize(input.quality),
    });

    let response: Response;
    try {
      response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
          'Api-Revision': this.apiRevision,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini request failed';
      throw new AiProviderError(
        `Gemini request failed before a response (${sanitize(message)}). Check network access and GEMINI_API_KEY.`,
        true,
        'GEMINI_NETWORK',
      );
    }

    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      throw mapHttpError(response.status, payload, model);
    }

    const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const status = typeof record.status === 'string' ? record.status : 'completed';
    if (status && status !== 'completed') {
      throw new AiProviderError(
        `Gemini interaction finished with status "${status}" and no usable image. Confirm GEMINI_IMAGE_MODEL=${model} is an image model (${DOCUMENTED_IMAGE_MODELS.join(', ')}).`,
        status === 'in_progress',
        'GEMINI_INCOMPLETE',
      );
    }

    const images = extractInlineImages(payload).filter((image) => image.bytes.length > 32);
    if (!images.length) {
      throw new AiProviderError(
        `Gemini model "${model}" returned no inline image bytes. Refusing to treat text output as a staged photo. Set GEMINI_IMAGE_MODEL to an image model such as gemini-2.5-flash-image.`,
        false,
        'GEMINI_NO_IMAGE',
      );
    }

    const usage = record.usage && typeof record.usage === 'object' ? (record.usage as Record<string, unknown>) : {};
    this.logger.log(`Gemini image edit completed model=${model} images=${images.length}`);
    return {
      images: images.slice(-1).map((image) => ({ buffer: image.bytes, mimeType: image.mimeType })),
      requestId: typeof record.id === 'string' ? record.id : undefined,
      inputTokens: numberOrUndefined(usage.total_input_tokens),
      outputTokens: numberOrUndefined(usage.total_output_tokens),
    };
  }
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function sanitize(message: string): string {
  return message.replace(/key=[^&\s]+/gi, 'key=redacted').slice(0, 500);
}

function mapHttpError(status: number, payload: unknown, model: string): AiProviderError {
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const error = record.error && typeof record.error === 'object' ? (record.error as Record<string, unknown>) : {};
  const apiMessage = typeof error.message === 'string' ? error.message : typeof record.message === 'string' ? record.message : '';
  const safe = sanitize(apiMessage);
  if (status === 404 || /not found|is not supported|unknown model/i.test(safe)) {
    return new AiProviderError(
      `Gemini model "${model}" is unavailable (${status}). ${safe} Set GEMINI_IMAGE_MODEL to a current image model: ${DOCUMENTED_IMAGE_MODELS.join(', ')}.`,
      false,
      'GEMINI_MODEL_UNAVAILABLE',
    );
  }
  if (status === 400 && /model|modality|image/i.test(safe)) {
    return new AiProviderError(
      `Gemini rejected model "${model}" (${status}). ${safe} This app will not fall back to a text-only model.`,
      false,
      'GEMINI_MODEL_REJECTED',
    );
  }
  const retryable = status === 429 || status >= 500;
  return new AiProviderError(
    `Gemini image request failed (${status}). ${safe || 'No error body returned.'}`,
    retryable,
    retryable ? 'GEMINI_TEMPORARY' : 'GEMINI_REJECTED',
  );
}
