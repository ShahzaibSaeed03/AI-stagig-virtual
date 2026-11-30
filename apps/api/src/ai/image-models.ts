/**
 * Image-capable Gemini model ids confirmed against the official Interactions API
 * model enum on 2026-11-30:
 * https://aistudio.google.com/api-reference/interactions-api/create-interaction
 *
 * gemini-2.5-flash-image is documented there as "Our native image generation model".
 * gemini-nano-banana-2.1 is also listed (Nano Banana 2.1). Text-only ids such as
 * gemini-2.5-flash are rejected so the app never silently falls back to text.
 */
export const DOCUMENTED_IMAGE_MODELS = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
  'nano-banana-pro-preview',
  'gemini-3.1-flash-image',
  'gemini-nano-banana-2.1',
] as const;

export const DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image';

const ALLOWED = new Set<string>(DOCUMENTED_IMAGE_MODELS);

const TEXT_ONLY = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-flash-latest',
  'gemini-pro-latest',
  'gemini-flash-lite-latest',
]);

export function assertImageModel(model: string): string {
  const normalized = model.trim();
  if (!normalized) {
    throw new Error(
      `GEMINI_IMAGE_MODEL is empty. Set it to an image model such as ${DEFAULT_IMAGE_MODEL}. Documented image models: ${DOCUMENTED_IMAGE_MODELS.join(', ')}.`,
    );
  }
  if (TEXT_ONLY.has(normalized)) {
    throw new Error(
      `Model "${normalized}" is a text model, not an image model. Refusing to fall back. Set GEMINI_IMAGE_MODEL to one of: ${DOCUMENTED_IMAGE_MODELS.join(', ')}.`,
    );
  }
  const looksLikeImageModel = /image/i.test(normalized) || ALLOWED.has(normalized);
  if (!looksLikeImageModel) {
    throw new Error(
      `Model "${normalized}" is not a recognized Gemini image model. Refusing to call it. Set GEMINI_IMAGE_MODEL to one of: ${DOCUMENTED_IMAGE_MODELS.join(', ')}.`,
    );
  }
  return normalized;
}

export function isDocumentedImageModel(model: string): boolean {
  return ALLOWED.has(model.trim()) || /image/i.test(model);
}
