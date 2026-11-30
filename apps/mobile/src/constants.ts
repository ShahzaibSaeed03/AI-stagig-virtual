export const ROOM_TYPES = [
  ['LIVING_ROOM', 'Living Room'],
  ['BEDROOM', 'Bedroom'],
  ['KITCHEN', 'Kitchen'],
  ['DINING_ROOM', 'Dining Room'],
  ['BATHROOM', 'Bathroom'],
  ['OFFICE', 'Office'],
  ['STUDIO_APARTMENT', 'Studio Apartment'],
  ['EMPTY_PROPERTY', 'Empty Property'],
  ['OTHER', 'Other'],
] as const;

export const STYLES = [
  ['MODERN_LUXURY', 'Modern Luxury'],
  ['SCANDINAVIAN', 'Scandinavian'],
  ['MINIMALIST', 'Minimalist'],
  ['JAPANDI', 'Japandi'],
  ['CONTEMPORARY', 'Contemporary'],
  ['MODERN_CLASSIC', 'Modern Classic'],
  ['INDUSTRIAL', 'Industrial'],
  ['TRADITIONAL', 'Traditional'],
  ['BOHEMIAN', 'Bohemian'],
  ['COASTAL', 'Coastal'],
] as const;

export const QUALITIES = [
  ['STANDARD', 'Standard', 'Natural listing photography'],
  ['HIGH', 'High', 'Refined materials and lighting'],
  ['ULTRA', 'Ultra', 'Editorial detail, where your plan allows it'],
] as const;

export type RoomType = (typeof ROOM_TYPES)[number][0];
export type Style = (typeof STYLES)[number][0];
export type Quality = (typeof QUALITIES)[number][0];

export function labelOf(list: readonly (readonly [string, string, ...string[]])[], value?: string) {
  return list.find((item) => item[0] === value)?.[1] ?? value ?? '';
}
