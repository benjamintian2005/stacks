import type { Query } from './query';
import { didKey, typedVerb } from './verbs';
import { withoutWanting } from './wish';

/**
 * What makes something a stack:
 *   1. It is finished: there is a moment after which you can say "I did it".
 *   2. A stranger could say it too, because they did the same thing or were there as well.
 *   3. You would have an opinion about it.
 * Everything in the word bank passes, and so does anything with a name of its own, like a film or a match.
 * For the rest the AI decides (./understand.ts). The few cases below are clear without it. When nobody can
 * tell, it passes: better a dull post than somebody who can't post.
 */
export const REASONS = ['unfinished', 'private', 'everyday'] as const;
/** The test it fails. */
export type Reason = (typeof REASONS)[number];

export const WHY_NOT: Record<Reason, string> = {
  unfinished: "Not stackable yet. A stack is something you finished, so you can say “I did it”.",
  private: 'Only the people who were there could say that. A stack is something anyone could do.',
  everyday: "That's too everyday to stack. Try something you'd tell a friend about.",
};

const STILL_GOING =
  /^(?:(?:i|we)(?:['’]?(?:m|re|ve)| am| are| have)?\s+)?(?:(?:still|currently|just|slowly|finally|been|now)\s+)*(?:learning|practi[cs]ing|training (?:for|to)|working on|trying to|studying for|saving(?: up)? for|planning|getting (?:into|better at)|preparing for|hoping to|thinking (?:about|of)|looking forward to|about to|half ?way through|in the middle of)\s/i;

const EVERYDAY = new Set(
  `brushed my teeth, flossed, showered, a shower, a bath, washed my hair, washed my hands, washed my face, got dressed, woke up, got up, got out of bed, slept, went to sleep, went to bed, a nap,
  napped, made my bed, made the bed, ate, ate breakfast, ate lunch, ate dinner, breakfast, lunch, dinner, a snack, drank water, coffee, a coffee, drank coffee, made coffee, went to work, work, worked,
  worked from home, commuted, drove to work, drove home, went home, home, went to school, school, went to class, class, homework, did homework, studied, laundry, did laundry, dishes, did the dishes,
  washed the dishes, cleaned, cleaned my room, cleaned the house, vacuumed, took out the trash, took the trash out, chores, errands, ran errands, groceries, bought groceries, grocery shopping,
  went grocery shopping, grocery store, walked the dog, walked my dog, fed the cat, fed the dog, checked my email, email, a meeting, went to a meeting, watched tv, tv, scrolled tiktok, tiktok,
  scrolled instagram, instagram, was on my phone, got gas, charged my phone, took the bus, bus, took the subway, subway, gym, went to the gym, worked out, nothing, did nothing, a walk, went for a walk,
  went outside, called my mom, paid bills, paid my bills, paid rent, went to the bathroom, the bathroom`
    .split(',')
    .map((wording) => didKey(wording)),
);

/** After these it is still the same: "took a shower". But "climbing gym" isn't the gym. */
const PLAIN_VERBS = ['went', 'went to', 'had', 'did', 'took', 'took a', 'got a'];

/** The test this clearly fails, or null when it passes or when there is no telling from the words alone. */
export function whyNot(query: Query): Reason | null {
  if (withoutWanting(query.full) !== query.full || STILL_GOING.test(query.full)) return 'unfinished';
  const verb = typedVerb(query);
  const wordings = [...(verb === null || PLAIN_VERBS.includes(verb) ? [query.own] : []), query.full, ...(verb ? [`${verb} ${query.own}`] : [])];
  // Lunch somewhere in particular is another matter.
  return !query.place && wordings.some((wording) => EVERYDAY.has(didKey(wording))) ? 'everyday' : null;
}
