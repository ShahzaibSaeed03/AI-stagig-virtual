export interface GeminiEditRequestInput {
  model: string;
  prompt: string;
  image: Buffer;
  mimeType: string;
  imageSize: '1K' | '2K' | '4K';
}

export interface GeminiInteractionBody {
  model: string;
  input: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mime_type: string }
  >;
  response_format: {
    type: 'image';
    mime_type: 'image/jpeg';
    delivery: 'inline';
    image_size: '1K' | '2K' | '4K';
  };
}

export function buildGeminiInteractionRequest(input: GeminiEditRequestInput): GeminiInteractionBody {
  return {
    model: input.model,
    input: [
      { type: 'text', text: input.prompt },
      {
        type: 'image',
        data: input.image.toString('base64'),
        mime_type: input.mimeType,
      },
    ],
    response_format: {
      type: 'image',
      mime_type: 'image/jpeg',
      delivery: 'inline',
      image_size: input.imageSize,
    },
  };
}
