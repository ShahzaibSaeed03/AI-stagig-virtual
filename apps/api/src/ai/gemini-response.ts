export interface ExtractedInlineImage {
  mimeType: string;
  bytes: Buffer;
}

interface LooseRecord {
  [key: string]: unknown;
}

function asRecord(value: unknown): LooseRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as LooseRecord;
}

function decodeBase64(data: string): Buffer | null {
  const trimmed = data.trim();
  if (!trimmed) return null;
  const payload = trimmed.includes(',') ? trimmed.slice(trimmed.indexOf(',') + 1) : trimmed;
  try {
    const bytes = Buffer.from(payload, 'base64');
    if (!bytes.length) return null;
    return bytes;
  } catch {
    return null;
  }
}

function mimeFrom(part: LooseRecord, fallback = 'image/png'): string {
  const mime = part.mimeType ?? part.mime_type;
  return typeof mime === 'string' && mime.startsWith('image/') ? mime : fallback;
}

function isThought(part: LooseRecord): boolean {
  return part.thought === true || part.thought === 'true';
}

function pushImage(images: ExtractedInlineImage[], mimeType: string, data: unknown) {
  if (typeof data !== 'string') return;
  const bytes = decodeBase64(data);
  if (!bytes) return;
  images.push({ mimeType, bytes });
}

function collectContent(content: unknown, images: ExtractedInlineImage[]) {
  if (!Array.isArray(content)) {
    const record = asRecord(content);
    if (record) collectPart(record, images);
    return;
  }
  for (const part of content) {
    const record = asRecord(part);
    if (record) collectPart(record, images);
  }
}

function collectPart(part: LooseRecord, images: ExtractedInlineImage[]) {
  if (isThought(part)) return;
  if (part.type === 'image') {
    pushImage(images, mimeFrom(part), part.data);
  }
  const inline = asRecord(part.inlineData) ?? asRecord(part.inline_data);
  if (inline && !isThought(inline)) {
    pushImage(images, mimeFrom(inline, mimeFrom(part)), inline.data);
  }
}

/**
 * Pulls inline image bytes from a Gemini Interactions response and from the
 * legacy generateContent `inlineData` / `inline_data` shape. Thought images
 * are ignored. URI-only images are not treated as bytes.
 */
export function extractInlineImages(response: unknown): ExtractedInlineImage[] {
  const images: ExtractedInlineImage[] = [];
  const root = asRecord(response);
  if (!root) return images;

  const outputImage = asRecord(root.output_image) ?? asRecord(root.outputImage);
  if (outputImage && !isThought(outputImage)) {
    pushImage(images, mimeFrom(outputImage), outputImage.data);
  }

  const steps = Array.isArray(root.steps) ? root.steps : [];
  for (const step of steps) {
    const record = asRecord(step);
    if (!record || isThought(record)) continue;
    if (record.type && record.type !== 'model_output' && record.type !== 'image') continue;
    collectContent(record.content ?? record.contents, images);
    if (record.type === 'image') collectPart(record, images);
  }

  const candidates = Array.isArray(root.candidates) ? root.candidates : [];
  for (const candidate of candidates) {
    const record = asRecord(candidate);
    if (!record) continue;
    const content = asRecord(record.content);
    const parts = content?.parts ?? record.parts;
    collectContent(parts, images);
  }

  return images;
}
