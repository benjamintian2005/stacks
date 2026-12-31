export const CATEGORIES = ['SPORTS', 'MUSIC', 'STAGE', 'OUTDOORS', 'PLACES', 'FOOD', 'GAMES', 'BOOKS', 'OTHER'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  SPORTS: 'Sports',
  MUSIC: 'Music',
  STAGE: 'Stage & screen',
  OUTDOORS: 'Outdoors',
  PLACES: 'Places',
  FOOD: 'Food',
  GAMES: 'Games',
  BOOKS: 'Books',
  OTHER: 'Everything else',
};

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}
