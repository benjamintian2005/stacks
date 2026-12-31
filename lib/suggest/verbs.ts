import type { Category } from '@/lib/categories';
import type { Query } from './query';
import { words } from './text';

/**
 * Every post is a sentence: "Sam went skydiving", "Ana listened to Blonde". The verb is the part between
 * the person and the thing. `thing` below is any title, with the key that says where it came from.
 */
type Named = { key?: string | null; title: string; category: Category; detail?: string };

/** Something people do rather than something with a name of its own: "did:skydiving". */
export const isActivity = (key: string | null | undefined) => key?.startsWith('did:') ?? false;

/**
 * The page for something without a catalog: same words, same page. Small words and plurals don't count, so
 * "the pottery class" is "pottery classes". The migration "what_did_you_do" does the same in SQL.
 */
export function didKey(name: string): string {
  const all = words(name);
  const rest = all.filter((word, i) => i === all.length - 1 || !/^(?:an?|the|my|some)$/.test(word));
  return `did:${rest.map((word) => (word.length > 3 ? word.replace(/([^s])s$/, '$1') : word)).join('-')}`.slice(0, 200);
}

/** Activities are stored the way they sit in a sentence ("skydiving"), so on their own they need a capital. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The name on its own, for headings and lists: "a pottery class" is "Pottery class". */
export const nameOf = (key: string | null | undefined, title: string) => (isActivity(key) ? capitalize(title.replace(/^(?:an?|the|my) (?=.)/i, '')) : title);

/** How the start of a sentence reads in the past tense. First match wins. */
const PAST: [RegExp, string][] = [
  [/finished(?: \w+)?(?: to)?$/, 'finished'],
  [/(?:listen(?:ed|ing) to|heard)$/, 'listened to'],
  [/binged?$/, 'binged'],
  [/rewatched$/, 'rewatched'],
  [/watch(?:ed|ing)?$/, 'watched'],
  [/(?:saw|see|seen|seeing)$/, 'saw'],
  [/reread$/, 'reread'],
  [/read(?:ing)?$/, 'read'],
  [/beat$/, 'beat'],
  [/play(?:ed|ing)$/, 'played'],
  [/hik(?:e|ed|ing)(?: up to| up| to| at| in| on)?$/, 'hiked'],
  [/climb(?:ed|ing)?(?: up to| up| to| at| in| on)?$/, 'climbed'],
  [/visit(?:ed|ing)?$/, 'visited'],
  [/explored?$/, 'explored'],
  [/toured$/, 'toured'],
  [/breakfast at$/, 'had breakfast at'],
  [/brunch at$/, 'had brunch at'],
  [/lunch at$/, 'had lunch at'],
  [/dinner at$/, 'had dinner at'],
  [/drinks at$/, 'had drinks at'],
  [/eat at$|ate at$/, 'ate at'],
  [/ate$/, 'ate'],
  [/(?:tried|try)$/, 'tried'],
  [/attended$/, 'went to'],
  [/trip to$/, 'took a trip to'],
  [/t(?:ook|aking) an?$/, 'took a'],
  [/t(?:ook|aking)$/, 'took'],
  [/r(?:ode|iding)$/, 'rode'],
  [/ran$/, 'ran'],
  [/did$/, 'did'],
  [/had$/, 'had'],
  [/got an?$/, 'got a'],
  [/(?:went|go|going|been|got|gone) to$/, 'went to'],
  [/(?:went|go|going|been|gone) on an?$/, 'went on a'],
  [/(?:went|go|going|gone)$/, 'went'],
];

export function typedVerb(query: Query): string | null {
  const verb = PAST.find(([pattern]) => pattern.test(query.lead))?.[1] ?? null;
  return verb?.endsWith(' a') && query.lead.endsWith(' an') ? `${verb}n` : verb;
}

const LISTEN = ['listened to'];
const LIVE = ['saw', 'went to'];
const EAT = ['ate at', 'had breakfast at', 'had brunch at', 'had lunch at', 'had dinner at', 'had drinks at'];
/** What you can do with each kind of thing, the usual one first. */
const VERBS: Record<Category, string[]> = {
  SPORTS: ['went to', 'watched', 'played in'],
  MUSIC: [...LIVE, ...LISTEN],
  STAGE: ['watched', 'saw', 'finished', 'binged', 'rewatched'],
  OUTDOORS: ['went to', 'hiked', 'climbed', 'explored', 'visited'],
  PLACES: ['visited', 'went to', 'explored', 'toured', 'hiked', 'climbed', ...EAT],
  FOOD: [...EAT, 'tried'],
  GAMES: ['played', 'finished', 'beat'],
  BOOKS: ['read', 'finished', 'reread', 'listened to'],
  OTHER: ['went to', 'saw', 'did', 'tried'],
};

const isRecording = ({ title, detail = '' }: Named) => !/ live$/.test(title) && /\b(album|song|single|ep|mixtape|soundtrack|score|recording)\b/i.test(detail);

/** The verbs that make sense for this thing, the likeliest first. */
export function verbsFor(thing: Named): string[] {
  if (isActivity(thing.key)) return ['did', 'went', 'went to', 'tried', 'took a', 'had', 'got a'];
  if (thing.category === 'MUSIC') return isRecording(thing) ? [...LISTEN, ...LIVE] : VERBS.MUSIC;
  return VERBS[thing.category];
}

/** "went" on its own only goes with activities, and nobody "read" a mountain: then the usual verb is used. */
export function chooseVerb(thing: Named, typed: string | null): string {
  const options = verbsFor(thing);
  return typed && (isActivity(thing.key) || options.includes(typed)) ? typed : options[0];
}

/** For something without a verb of its own: "Sam stacked beach day". */
export const USUAL_VERB = 'stacked';

/** What to show for a post, including those from before verbs were kept. An empty verb is part of the title. */
export function sentence(post: { verb: string | null; title: string; catalogKey: string | null; category: Category }): string {
  if (post.verb !== null) return post.verb;
  return isActivity(post.catalogKey) ? USUAL_VERB : verbsFor(post)[0];
}

/** The same without the name: "watched it", "went", "ate there". */
export const didIt = (verb: string) => (verb === 'went to' ? 'went' : / at$/.test(verb) ? verb.replace(/ at$/, ' there') : `${verb} it`);

const PAST_TENSE =
  /^(?:(?!(?:speed|seed|weed|feed|need|bed|red)\b)\w{2,}ed|went|took|got|ate|saw|made|ran|rode|swam|flew|drove|built|met|won|lost|caught|held|fed|broke|sang|gave|found|slept|spent|stood|threw|wore|wrote|did|had|left|quit|bought|sold|taught|dove|hit|shot|sat|drank|fell|snuck|grew|drew|fought|froze|blew|brought|chose|dug|spun|swung|woke|spoke|led|lit)$/i;

/** "jumped off a cliff" already says what was done with it. */
export const startsWithVerb = (title: string) =>
  PAST_TENSE.test(title.split(/\s+/)[0]) || /^(?:pet|put|cut|set|shut|let|bet)\s+(?:an?|the|my|our|some|\d+)\s/i.test(title);

/** Phones capitalise the first word. Undo that unless the rest is capitalised as well, like a name. */
function asInSentence(text: string): string {
  const rest = text.split(/\s+/).slice(1).join(' ');
  return /\p{Lu}/u.test(rest) || /^\p{Lu}{2}/u.test(text) || /^I\b/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** Something nobody has named yet, in the user's own words. It starts a page that the next person can join. */
export function inOwnWords(query: Query): { key: string; title: string; verb: string; place: string | null } {
  const verb = typedVerb(query);
  const title = asInSentence(query.own);
  // "jumped off a cliff" already has its verb. "beach day" has none.
  return { key: didKey(title), title, verb: verb ?? (startsWithVerb(title) ? '' : USUAL_VERB), place: query.place };
}
