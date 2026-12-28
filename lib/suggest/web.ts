import { searchConcerts, toTour } from './concerts';
import { searchPlaces } from './places';
import { parseQuery } from './query';
import { autocorrection, mergeSuggestions } from './rank';
import { bestMatch, kindsMentioned, keywords, words } from './text';
import type { Suggestion } from './types';
import { fetchPages, scorePages, searchTerms, type WikiPage } from './wikipedia';

/** Good enough to stop asking. */
const GOOD = 0.93;

/** Everything the browser looks up itself: Wikipedia, tour dates, and places. */
export async function searchWeb(text: string, today: string, signal: AbortSignal): Promise<Suggestion[]> {
  const query = parseQuery(text, today);
  const pages = new Map<number, WikiPage>();
  const add = (found: WikiPage[]) => found.forEach((page) => pages.has(page.id) || pages.set(page.id, page));
  const score = () => scorePages(query, [...pages.values()]);
  const best = () => Math.max(0, ...score().map((page) => page.score));

  // One request is usually enough. Only a poor answer is worth asking again in other words.
  let failure: unknown = null;
  const terms = searchTerms(query);
  const attempts: ['title' | 'page', string][] = [...terms.slice(0, 2).map((t): ['title', string] => ['title', t]), ['page', terms.at(-1) ?? query.core]];
  for (const [kind, words] of attempts) {
    try {
      add(await fetchPages(kind, words, signal));
      failure = null;
    } catch (error) {
      failure = error;
      if (signal.aborted) throw error;
      break;
    }
    if (best() >= GOOD) break;
  }

  const articles = score().sort((a, b) => b.score - a.score);
  const kinds = kindsMentioned(query.full);

  const bestTour = articles.find((page) => toTour(pages.get(Number(page.key?.split(':')[1]))!));
  // Whichever was named: "eras tour in new orleans" is the tour, not a band called Erasure.
  const performer = articles.find((page) => page.performer && page.score >= 0.7 && page.score > (bestTour?.score ?? 0));
  // "eras tour metlife" finds the tour; "kendrick metlife" finds it by the artist in its description.
  const typed = keywords(query.core);
  const tours = [...pages.values()].flatMap((page) => toTour(page) ?? []).filter((tour) => typed.some((word) => bestMatch(word, words(`${tour.title} ${tour.artist}`)) > 0.7));
  const isConcert = (performer || tours.length > 0) && (kinds.length === 0 || kinds.includes('MUSIC'));
  const sure = autocorrection(mergeSuggestions(articles));
  const wantsPlaces = !isConcert && (kinds[0] === 'FOOD' || kinds[0] === 'PLACES' || !sure);

  const more = await Promise.allSettled([
    isConcert ? searchConcerts(query, performer?.performer ? { name: performer.performer } : null, tours, today) : [],
    wantsPlaces ? searchPlaces(query, signal) : [],
  ]);
  const extra = more.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  if (failure && extra.length === 0) throw failure;
  return [...articles, ...extra];
}
