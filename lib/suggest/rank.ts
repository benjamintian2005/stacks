import type { Query } from './query';
import { bestMatch, keywords, normalize, words } from './text';
import type { Suggestion } from './types';

const WORTH_SHOWING = 0.55;
/** Next to an excellent match, things that only look a bit like it are noise. */
const EXCELLENT = 0.95;
const WORTH_SHOWING_THEN = 0.75;
const SURE = 0.85;
const CLEAR_LEAD = 0.04;
/** Restaurants and bars share names all over the world, so one has to stand out much more. */
const CLEAR_LEAD_FOR_FOOD_AND_PLACES = 0.15;
const MOST = 6;
/** With a sure match on top, a couple of alternatives are enough. */
const MOST_WHEN_SURE = 3;

function isSame(a: Suggestion, b: Suggestion): boolean {
  if (a.key !== null && a.key === b.key) return true;
  if (normalize(a.title) !== normalize(b.title)) return false;
  // Two articles, or two entries on the map, with one name are different things: there are two Mission Peaks.
  const catalog = (s: Suggestion) => s.key?.split(':')[0];
  if (a.key && b.key && catalog(a) === catalog(b) && a.source !== 'yours' && b.source !== 'yours') return false;
  // Two nights of one tour, or two meetings of the same teams, are different things.
  if (a.date || b.date) return a.date === b.date;
  return a.source !== b.source || a.detail === b.detail;
}

const LOCAL = ['OUTDOORS', 'PLACES', 'FOOD'];
/** Just over CLEAR_LEAD, so it settles a tie between namesakes but never beats a better match. */
const HEAD_START = 0.05;

/** Of two peaks or diners with the same name, the one in the user's own state is likelier. */
export function favourNearby(suggestions: Suggestion[], areaName: string | null): Suggestion[] {
  const region = areaName?.split(', ').at(-1)?.toLowerCase();
  if (!region) return suggestions;
  return suggestions.map((s) =>
    LOCAL.includes(s.category) && `${s.detail} ${s.location ?? ''}`.toLowerCase().includes(region) ? { ...s, score: s.score + HEAD_START } : s,
  );
}

/** Best first, without weak matches or the same thing twice. */
export function mergeSuggestions(suggestions: Suggestion[]): Suggestion[] {
  // "World Cup game" is waiting for a team; look-alikes from the web would only be noise.
  const needsTeam = suggestions.some((s) => s.vague && s.source === 'worldcup');
  const candidates = needsTeam ? suggestions.filter((s) => s.vague || s.source === 'yours') : suggestions;

  const kept: Suggestion[] = [];
  for (const suggestion of [...candidates].sort((a, b) => b.score - a.score)) {
    if (suggestion.score < (kept[0]?.score >= EXCELLENT ? WORTH_SHOWING_THEN : WORTH_SHOWING)) break;
    if (!kept.some((other) => isSame(other, suggestion))) kept.push(suggestion);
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
  const lead = first.source === 'places' || first.category === 'FOOD' ? CLEAR_LEAD_FOR_FOOD_AND_PLACES : CLEAR_LEAD;
  if (second && first.score - second.score < lead) return null;
  return first;
}

/**
 * Is there nothing left for the AI to add? Either the wording is a name we know, or the person has to
 * choose between several nights anyway. A good score alone isn't enough: "swam with manatees" is close
 * to "swam", and "zelda game" to a charity event called Zeldathon.
 */
export function isSettled(suggestions: Suggestion[], query: Query): boolean {
  const [first] = suggestions;
  if (!first) return false;
  if (first.vague || suggestions.some((s) => s.source === 'concerts') || (first.date && first.score >= 0.9)) return true;
  if (!autocorrection(suggestions)) return false;
  // Our own list knows many wordings of an activity, so there only an exact one scores this high.
  if (first.score >= 1) return true;
  const known = words(`${first.title} ${first.detail}`);
  return first.score >= 0.9 && keywords(query.own).every((word) => bestMatch(word, known) >= 0.9);
}
