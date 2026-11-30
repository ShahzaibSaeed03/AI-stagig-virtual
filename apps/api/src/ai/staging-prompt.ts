import { ImageQuality, RoomType, StagingStyle } from '@prisma/client';

const ROOM_LABELS: Record<RoomType, string> = {
  LIVING_ROOM: 'living room',
  BEDROOM: 'bedroom',
  KITCHEN: 'kitchen',
  DINING_ROOM: 'dining room',
  BATHROOM: 'bathroom',
  OFFICE: 'home office',
  STUDIO_APARTMENT: 'studio apartment',
  EMPTY_PROPERTY: 'empty property interior',
  OTHER: 'interior room',
};

const STYLE_LABELS: Record<StagingStyle, string> = {
  MODERN_LUXURY: 'modern luxury',
  SCANDINAVIAN: 'Scandinavian',
  MINIMALIST: 'minimalist',
  JAPANDI: 'Japandi',
  CONTEMPORARY: 'contemporary',
  MODERN_CLASSIC: 'modern classic',
  INDUSTRIAL: 'industrial',
  TRADITIONAL: 'traditional',
  BOHEMIAN: 'bohemian',
  COASTAL: 'coastal',
};

const QUALITY_NOTES: Record<ImageQuality, string> = {
  STANDARD: 'Photorealistic listing photography, natural color, clean composition.',
  HIGH: 'High-end architectural photography with refined materials, layered lighting, and precise furniture scale.',
  ULTRA: 'Ultra-detailed luxury editorial interior photography, physically plausible materials, soft natural light, and crisp but realistic shadows.',
};

export function buildStagingPrompt(input: {
  roomType: RoomType;
  style: StagingStyle;
  quality: ImageQuality;
  customInstructions?: string | null;
}): string {
  const custom = sanitizeInstructions(input.customInstructions);
  const lines = [
    `Virtually stage this existing ${ROOM_LABELS[input.roomType]} photograph in a ${STYLE_LABELS[input.style]} interior style.`,
    'Preserve the existing architecture exactly: walls, windows, doors, ceiling, floor, built-ins, camera angle, perspective, and room geometry must remain unchanged.',
    'Add only furniture, decor, rugs, and lighting that belong in this same room.',
    'Keep realistic proportions, lighting, and contact shadows. Furniture must sit on the floor with believable scale relative to doors and windows.',
    'Do not change the room into an unrelated room. Do not move or resize windows, doors, walls, the ceiling, or the floor. Do not change the camera.',
    'Do not add people, pets, readable brand logos, watermarks, or warped furniture.',
    QUALITY_NOTES[input.quality],
  ];
  if (custom) {
    lines.push(`Additional client instructions, applied only when they do not conflict with preserving the architecture: ${custom}`);
  }
  return lines.join('\n');
}

export function sanitizeInstructions(value?: string | null): string {
  if (!value) return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2000);
}

export function qualityToImageSize(quality: ImageQuality): '1K' | '2K' | '4K' {
  if (quality === 'ULTRA') return '4K';
  if (quality === 'HIGH') return '2K';
  return '1K';
}

export function creditCostForQuality(quality: ImageQuality): number {
  if (quality === 'ULTRA') return 4;
  if (quality === 'HIGH') return 2;
  return 1;
}
