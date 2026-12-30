import type { Category } from '@/lib/categories';
import { scoreText } from './text';
import type { Suggestion } from './types';
import { isActivity } from './verbs';

export type PastExperience = { title: string; verb: string | null; category: Category; catalogKey: string | null; location: string | null };

/** One night only: a particular game or concert can't be gone to again. */
const ONE_OFF = /^(?:game:|worldcup:\d{4}-\d|wikipedia:\d+:)/;

/** Things you logged before, so going back to a place or event uses the same name. Only ever your own. */
export function searchHistory(query: string, past: PastExperience[], limit = 3): Suggestion[] {
  return past
    .filter((item) => !item.catalogKey || !ONE_OFF.test(item.catalogKey))
    .map((item) => ({
      key: item.catalogKey,
      title: item.title,
      verb: isActivity(item.catalogKey) ? (item.verb ?? undefined) : undefined,
      detail: 'You stacked this before',
      category: item.category,
      // Going skydiving again doesn't mean going to the same place again.
      location: isActivity(item.catalogKey) ? undefined : (item.location ?? undefined),
      source: 'yours' as const,
      score: scoreText(query, item.title, item.location ?? '') * 0.98,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
