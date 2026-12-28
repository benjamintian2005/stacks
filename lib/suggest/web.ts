import { searchPlaces } from './places';
import { autocorrection, mergeSuggestions } from './rank';
import { guessCategory } from './text';
import type { Suggestion } from './types';
import { searchWikipedia } from './wikipedia';

/**
 * Looks beyond our own data. Asks for places only when Wikipedia has no clear answer, or when it
 * sounds like food, where the famous place is often not the one you ate at.
 */
export async function searchWeb(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  const [articles] = await Promise.allSettled([searchWikipedia(query, signal)]);
  if (
    articles.status === 'fulfilled' &&
    guessCategory(query) !== 'FOOD' &&
    autocorrection(mergeSuggestions(articles.value))
  ) {
    return articles.value;
  }

  const [places] = await Promise.allSettled([searchPlaces(query, signal)]);
  if (articles.status === 'rejected' && places.status === 'rejected') throw articles.reason;
  return [
    ...(articles.status === 'fulfilled' ? articles.value : []),
    ...(places.status === 'fulfilled' ? places.value : []),
  ];
}
