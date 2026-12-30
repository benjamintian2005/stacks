import type { Category } from '@/lib/categories';
import BOOKS from './bank/books';
import FOOD from './bank/food';
import GAMES from './bank/games';
import MUSIC from './bank/music';
import OTHER from './bank/other';
import OUTDOORS from './bank/outdoors';
import PLACES from './bank/places';
import SPORTS from './bank/sports';
import STAGE from './bank/stage';
import type { Query } from './query';
import { isGeneric, placeLabel, scoreText, wordMatch, words } from './text';
import type { Suggestion } from './types';
import { didKey, typedVerb } from './verbs';

/**
 * The word bank: things people do, so that the usual wordings meet on one page at once and without asking
 * the AI. Everything in it passes the three tests in ./stackable.ts. One per line: verb, name as it reads in
 * a sentence, then other ways to say it. The verb is empty when it is part of the name: "built a treehouse".
 * Anything missing still works: it gets its page from the AI or from the first person's own words.
 * It is large, so only the server may import it.
 */
const BANK: Record<Category, string> = { SPORTS, MUSIC, STAGE, OUTDOORS, PLACES, FOOD, GAMES, BOOKS, OTHER };

export type Activity = { key: string; category: Category; verb: string; name: string; also: string[] };

export const ACTIVITIES: Activity[] = Object.entries(BANK).flatMap(([category, lines]) =>
  lines.trim().split('\n').map((line) => {
    const [verb, name, also] = line.split('|');
    return { key: didKey(name), category: category as Category, verb, name, also: also.split(',').map((a) => a.trim()).filter(Boolean) };
  }),
);

const byKey = new Map(ACTIVITIES.map((activity) => [activity.key, activity]));
export const activityByKey = (key: string) => byKey.get(key);

/** Every wording, with its verb and without. Names come last, so they win. */
const byWording = new Map(
  [...ACTIVITIES.flatMap((activity) => activity.also.map((also) => ({ activity, name: also }))), ...ACTIVITIES.map((activity) => ({ activity, name: activity.name }))].flatMap(
    ({ activity, name }): [string, Activity][] => [[didKey(`${activity.verb} ${name}`), activity], [didKey(name), activity]],
  ),
);
/** The activity that goes by exactly this name, whichever of its names it is: "parachuting" is skydiving. */
export const activityCalled = (name: string) => byWording.get(didKey(name));

/** These don't tell activities apart. */
const isLittle = (word: string) => /^(?:an?|the|my|our|of|in|on|at|to|with|for|and|from|by)$/.test(word);

/** Which activities use a word, to skip all the others. */
const byWord = new Map<string, Set<Activity>>();
for (const activity of ACTIVITIES) {
  for (const word of [activity.name, ...activity.also].flatMap(words)) {
    if (!isLittle(word)) byWord.set(word, (byWord.get(word) ?? new Set()).add(activity));
  }
}

function sharingAWord(text: string): Activity[] {
  const typed = words(text).filter((word) => !isLittle(word));
  const found = new Set<Activity>();
  for (const [word, activities] of byWord) if (typed.some((t) => wordMatch(t, word) > 0)) activities.forEach((activity) => found.add(activity));
  return [...found];
}

/** Verbs for taking something in. After these, "Camping" is the TV series. */
const MEDIA_VERBS = ['watched', 'rewatched', 'binged', 'read', 'reread', 'finished', 'listened to', 'beat'];

/** "went camping" is about camping, not about the series called Camping. */
const HEAD_START = 0.06;
const SURE = 0.85;
/** "piano" is only half of "a piano lesson": worth offering, not worth swapping in. */
const HALF = 0.84;
/** "camping trip" is camping, but a fishing game isn't fishing. */
const ADDS_NOTHING = /^(?:trip|visit|time|first|last|night|day|today|yesterday)$/;

/** "skydiv" is nearly there, but "house" is a long way from a houseboat. */
const isClose = (typed: string, word: string) => wordMatch(typed, word) > 0 && !(word.startsWith(typed) && typed.length < 0.65 * word.length);

function scoreName(wording: string, name: string): number {
  const score = scoreText(wording, name);
  if (score < SURE) return score;
  const typed = words(wording);
  const named = words(name);
  const covers = (some: string[], all: string[], skip: (word: string) => boolean) => all.every((word) => skip(word) || some.some((other) => isClose(other, word) || isClose(word, other)));
  return covers(typed, named, isLittle) && covers(named, typed, (word) => isLittle(word) || !isGeneric(word) || ADDS_NOTHING.test(word)) ? score : Math.min(score, HALF);
}

/** "dan's birthday" is a birthday to everybody else. */
const WHOSE = /^(?:[\p{L}-]+ ){0,2}[\p{L}-]+['’]s?\s+(?=(?:birthday|bday|wedding|graduation|funeral|housewarming|baptism|recital|(?:[\p{L}-]+ ){0,2}(?:party|shower|mitzvah))$)/iu;
/** Not quite the same name: "My Best Friend's Wedding" is a film first. */
const SOMEONES = 0.95;

export function searchActivities(query: Query, limit = 3): Suggestion[] {
  const verb = typedVerb(query);
  const place = query.place ? placeLabel(query.place) : undefined;
  // "played pool" is billiards, a pool on its own isn't.
  const find = (...wordings: string[]) => wordings.map(activityCalled).find(Boolean);
  const asSaid = find(query.full, ...(verb ? [`${verb} ${query.whole}`] : []));
  // "finished a puzzle" is still a puzzle.
  if (verb && MEDIA_VERBS.includes(verb) && !asSaid) return [];
  const exact = asSaid ?? find(query.whole);
  const someones = exact ? undefined : WHOSE.test(query.own) ? find(query.own.replace(WHOSE, '')) : undefined;

  // "swam with sharks" is more than swimming, so leaving out the company counts for a little less.
  const wordings: [string, number][] = [[query.own, 1], [query.subject, query.subject === query.own ? 1 : 0.92]];
  if (verb) wordings.push([`${verb} ${query.own}`, 1]);
  if (!query.place) wordings.push([query.full, 1]);

  return sharingAWord(query.full)
    .map((activity): Suggestion => {
      const isExact = activity === exact;
      const score = isExact ? 1 : Math.max(...[activity.name, ...activity.also].flatMap((name) => wordings.map(([wording, weight]) => scoreName(wording, name) * weight)));
      // "slept in a cabin in the woods" is a name, and the woods aren't a place.
      const where = isExact ? undefined : place;
      return {
        key: activity.key,
        title: activity.name,
        verb: activity.verb,
        detail: where ? `Activity, in ${where}` : 'Activity',
        category: activity.category,
        location: where,
        source: 'activity',
        // Only a really close match gets the advantage: "shark" alone shouldn't beat everything about sharks.
        score: activity === someones ? SOMEONES : isExact || (!exact && score >= SURE) ? score + HEAD_START : Math.min(score, HALF) * 0.9,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
