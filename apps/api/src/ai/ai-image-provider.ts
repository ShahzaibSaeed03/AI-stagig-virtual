import { ImageQuality } from '@prisma/client';

export const AI_IMAGE_PROVIDER = Symbol('AI_IMAGE_PROVIDER');

export interface AiEditInput {
  image: Buffer;
  mimeType: string;
  prompt: string;
  quality: ImageQuality;
}

export interface AiEditImage {
  buffer: Buffer;
  mimeType: string;
}

export interface AiEditResult {
  images: AiEditImage[];
  requestId?: string;
  inputTokens?: number;
  outputTokens?: number;
  raw?: unknown;
}

export interface AiImageProvider {
  readonly name: string;
  editImage(input: AiEditInput): Promise<AiEditResult>;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly code = 'AI_PROVIDER_ERROR',
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}
