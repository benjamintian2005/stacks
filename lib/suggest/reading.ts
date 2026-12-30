import type { Category } from '@/lib/categories';
import { mergeSuggestions } from './rank';
import type { Reason } from './stackable';
import type { Suggestion } from './types';
import { didKey } from './verbs';

/** What the AI made of someone's words, see ./understand.ts. This part runs in the browser. */
export type Candidate = Pick<Suggestion, 'title' | 'detail' | 'category'>;

export type Reading =
  /** It is candidate number `index`. */
  | { answer: 'candidate'; index: number; verb: string; place: string | null }
  /** None of them, but it has a name of its own: a film, a festival. Only counts once a search finds it. */
  | { answer: 'named'; name: string; verb: string; category: Category; place: string | null }
  /** None of them. It is something people do. If their own words fail a test, this is the closest thing that passes. `known`: it is in the word bank. */
  | { answer: 'activity'; name: string; verb: string; category: Category; place: string | null; fails: Reason | null; known: boolean }
  /** Not stackable, and nothing close to it is either. */
  | { answer: 'none'; fails: Reason }
  /** Several fit equally well, so the person has to choose. */
  | { answer: 'unclear' };

export const MOST_CANDIDATES = 12;

export const failedTest = (reading: Reading | null): Reason | null => (reading && 'fails' in reading ? reading.fails : null);

/** Above anything a search can score, so it settles the matter. */
const DECIDED = 1.3;

/**
 * Turns the answer into a suggestion like any other. For something with a name of its own, `candidates`
 * are what a search for that name found.
 */
export function applyReading(reading: Reading | null, candidates: Suggestion[]): Suggestion[] {
  if (!reading || reading.answer === 'unclear' || reading.answer === 'none') return [];
  if (reading.answer === 'named') {
    const [first] = mergeSuggestions(candidates);
    return first && !first.vague && first.score >= 0.9 ? [{ ...first, verb: reading.verb, location: first.location ?? reading.place ?? undefined, score: DECIDED }] : [];
  }
  if (reading.answer === 'candidate') {
    const chosen = candidates[reading.index];
    // A page that says "some Knicks game" still needs to know which.
    return chosen ? [{ ...chosen, verb: chosen.verb ?? reading.verb, location: chosen.location ?? reading.place ?? undefined, score: DECIDED }] : [];
  }
  const { name, verb, category, place } = reading;
  return [
    { key: didKey(name), title: name, verb, category, detail: place ? `Activity, in ${place}` : 'Activity', location: place ?? undefined, source: 'ai', score: DECIDED },
  ];
}
