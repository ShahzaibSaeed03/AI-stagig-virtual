import { readFileSync } from 'fs';
import { resolve } from 'path';
import { buildGeminiInteractionRequest } from '../src/ai/gemini-request';
import { extractInlineImages } from '../src/ai/gemini-response';
import { assertImageModel } from '../src/ai/image-models';
import { buildStagingPrompt } from '../src/ai/staging-prompt';

describe('Gemini request and response', () => {
  it('builds a request whose inline image bytes match the source photo', () => {
    const image = Buffer.from('room-photo-bytes');
    const body = buildGeminiInteractionRequest({
      model: 'gemini-2.5-flash-image',
      prompt: 'stage this room',
      image,
      mimeType: 'image/jpeg',
      imageSize: '1K',
    });
    const imagePart = body.input[1];
    expect(imagePart.type).toBe('image');
    if (imagePart.type !== 'image') return;
    expect(imagePart.mime_type).toBe('image/jpeg');
    expect(Buffer.from(imagePart.data, 'base64').equals(image)).toBe(true);
    expect(body.response_format.delivery).toBe('inline');
    expect(body.model).toBe('gemini-2.5-flash-image');
  });

  it('extracts inline image bytes from a generateContent fixture and skips thought parts', () => {
    const fixture = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/gemini-inline-response.json'), 'utf8'));
    const images = extractInlineImages(fixture);
    expect(images).toHaveLength(1);
    expect(images[0].mimeType).toBe('image/png');
    expect(images[0].bytes.equals(Buffer.from(fixture.candidates[0].content.parts[1].inlineData.data, 'base64'))).toBe(true);
    expect(images[0].bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
  });

  it('extracts inline image bytes from an Interactions fixture', () => {
    const fixture = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/gemini-interaction-response.json'), 'utf8'));
    const images = extractInlineImages(fixture);
    expect(images).toHaveLength(1);
    expect(images[0].bytes.toString('utf8')).toBe('inline-image-bytes');
    expect(images[0].mimeType).toBe('image/jpeg');
  });

  it('accepts documented image models and rejects text models', () => {
    expect(assertImageModel('gemini-2.5-flash-image')).toBe('gemini-2.5-flash-image');
    expect(assertImageModel('gemini-nano-banana-2.1')).toBe('gemini-nano-banana-2.1');
    expect(() => assertImageModel('gemini-2.5-flash')).toThrow(/text model/);
    expect(() => assertImageModel('gemini-2.5-pro')).toThrow(/text model/);
    expect(() => assertImageModel('not-a-model')).toThrow(/not a recognized Gemini image model/);
  });

  it('tells the model to preserve architecture', () => {
    const prompt = buildStagingPrompt({
      roomType: 'LIVING_ROOM',
      style: 'JAPANDI',
      quality: 'HIGH',
      customInstructions: 'Add a linen sofa',
    });
    expect(prompt).toContain('walls');
    expect(prompt).toContain('windows');
    expect(prompt).toContain('doors');
    expect(prompt).toContain('ceiling');
    expect(prompt).toContain('floor');
    expect(prompt).toContain('perspective');
    expect(prompt).toContain('lighting');
    expect(prompt).toContain('shadows');
    expect(prompt).toContain('unrelated room');
    expect(prompt).toContain('linen sofa');
  });
});
