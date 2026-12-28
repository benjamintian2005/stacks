export const CATEGORIES = ['SPORTS', 'MUSIC', 'STAGE', 'OUTDOORS', 'PLACES', 'FOOD', 'OTHER'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  SPORTS: 'Sports',
  MUSIC: 'Music',
  STAGE: 'Stage & screen',
  OUTDOORS: 'Outdoors',
  PLACES: 'Places',
  FOOD: 'Food',
  OTHER: 'Everything else',
};

/** Slab colour. Every one of these carries near-black text at 7:1 contrast or better. */
export const CATEGORY_COLOR: Record<Category, string> = {
  SPORTS: 'bg-sports',
  MUSIC: 'bg-music',
  STAGE: 'bg-stage',
  OUTDOORS: 'bg-outdoors',
  PLACES: 'bg-places',
  FOOD: 'bg-food',
  OTHER: 'bg-other',
};

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}
