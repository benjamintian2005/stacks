import type { Suggestion } from './types';
import { normalize } from './text';

const WORTH_SHOWING = 0.55;
const SURE = 0.85;
const CLEAR_LEAD = 0.04;
/** Restaurants and bars share names all over the world, so one has to stand out much more. */
const CLEAR_LEAD_FOR_PLACES = 0.2;

const MOST = 6;
/** With a sure match on top, a couple of alternatives are enough. */
const MOST_WHEN_SURE = 3;

/** Best first, without weak matches or the same thing twice. */
export function mergeSuggestions(suggestions: Suggestion[]): Suggestion[] {
  // "World Cup game" is waiting for a team; look-alikes from the web would only be noise.
  const vague = suggestions.some((suggestion) => suggestion.vague);
  const candidates = vague ? suggestions.filter((s) => s.vague || s.source === 'yours') : suggestions;

  const kept: Suggestion[] = [];
  for (const suggestion of [...candidates].sort((a, b) => b.score - a.score)) {
    if (suggestion.score < WORTH_SHOWING) break;
    const duplicate = kept.some(
      (other) =>
        (suggestion.key !== null && other.key === suggestion.key) ||
        (normalize(other.title) === normalize(suggestion.title) &&
          (other.source !== suggestion.source || other.detail === suggestion.detail)),
    );
    if (!duplicate) kept.push(suggestion);
    if (kept.length === MOST) break;
  }
  return autocorrection(kept) ? kept.slice(0, MOST_WHEN_SURE) : kept;
}

/**
 * The one to swap in without asking, if there is one: a very good match that nothing else comes
 * close to. Expects the output of mergeSuggestions.
 */
export function autocorrection(suggestions: Suggestion[]): Suggestion | null {
  const [first, second] = suggestions;
  if (!first || first.vague || first.score < SURE) return null;
  const lead = first.source === 'places' ? CLEAR_LEAD_FOR_PLACES : CLEAR_LEAD;
  if (second && first.score - second.score < lead) return null;
  return first;
}
