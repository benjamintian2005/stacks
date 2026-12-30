import type { Category } from '@/lib/categories';

/** Small words. They only matter when they are part of a name, like the "it" in It Takes Two. */
const SMALL = new Set(
  ('i we my our me us it its is was were be been the a an and or of to at in on for with from by went go going saw see seen did had got ' +
    'last night day today yesterday time first').split(' '),
);

/** Words that say what kind of thing it was, without saying which one. */
const GENERIC = new Set(
  ('live game games match matches concert concerts show gig vs v versus broadway musical movie film book novel album song series tv ' +
    'episode season hike trip visit dinner lunch brunch tour restaurant').split(' '),
);

/** Short forms people use for places. */
const PLACE_NAMES: Record<string, string> = {
  msg: 'madison square garden',
  nyc: 'new york',
  ny: 'new york',
  nj: 'new jersey',
  la: 'los angeles',
  sf: 'san francisco',
  dc: 'washington',
  philly: 'philadelphia',
  vegas: 'las vegas',
  nola: 'new orleans',
  atl: 'atlanta',
  uk: 'united kingdom',
};

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The word bank is compared with everything anyone types, so its words are only worked out once. */
const known = new Map<string, string[]>();
const MOST_KNOWN = 20_000;

export function words(text: string): string[] {
  const before = known.get(text);
  if (before) return before;
  const normalized = normalize(text);
  const result = normalized ? normalized.split(' ') : [];
  if (known.size >= MOST_KNOWN) known.clear();
  known.set(text, result);
  return result;
}

export function expandPlace(text: string): string {
  return words(text)
    .map((word) => PLACE_NAMES[word] ?? word)
    .join(' ');
}

/** "msg" becomes Madison Square Garden and "santa cruz" gets its capitals. Other spellings stay as typed. */
export function placeLabel(text: string): string {
  const expanded = expandPlace(text);
  const label = expanded === normalize(text) ? text : expanded;
  return label === label.toLowerCase() ? label.replace(/(^|[\s-])(\p{Ll})(?!f\b|he\b)/gu, (_, before: string, letter: string) => before + letter.toUpperCase()) : label;
}

const weight = (word: string) => (SMALL.has(word) ? 0.15 : 1);

/** The words that carry meaning. Falls back to every word when none of them do. */
export function keywords(text: string): string[] {
  const all = words(text);
  const strong = all.filter((word) => !SMALL.has(word) && !GENERIC.has(word));
  return strong.length > 0 ? strong : all;
}

export const isGeneric = (word: string) => GENERIC.has(word);
export const isSmall = (word: string) => SMALL.has(word);

/** Edit distance where swapping two neighbouring letters counts as one typo. Stops early past `max`. */
function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
      }
    }
    if (Math.min(...current) > max) return max + 1;
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

/** 0..1: how likely it is that `typed` was meant to be `target`. */
export function wordMatch(typed: string, target: string): number {
  if (typed === target) return 1;
  // Numbers have to be right: 2022 is not a typo for 2026.
  if (/\d/.test(typed) || /\d/.test(target)) return 0;
  // Still typing: "knick" is nearly Knicks, while "eras" is only a little like Erasure.
  if (typed.length >= 3 && target.startsWith(typed)) return 0.7 + (0.22 * typed.length) / target.length;
  if (typed.length < 4) return 0;
  const allowed = typed.length >= 7 ? 2 : 1;
  const distance = typos(typed, target, allowed);
  return distance <= allowed ? 0.9 - 0.1 * distance : 0;
}

export function bestMatch(typed: string, targets: string[]): number {
  return targets.reduce((best, target) => Math.max(best, wordMatch(typed, target)), 0);
}

export function yearsIn(text: string): string[] {
  return text.match(/\b(?:19|20)\d{2}\b/g) ?? [];
}

const withoutArticle = (text: string) => normalize(text).replace(/^(?:the|a|an) (?=.)/, '');

/**
 * How well a known thing fits what was typed: mostly "are the typed words in it", partly "is it only
 * those words", so "eras tour" prefers The Eras Tour over The Eras Tour Book. The same name is 1.
 */
export function scoreText(query: string, title: string, context = ''): number {
  if (!normalize(query) || !normalize(title)) return 0;
  if (withoutArticle(query) === withoutArticle(title)) return 1;
  const titleWords = words(title);
  const contextWords = words(context);

  let found = 0;
  let total = 0;
  for (const word of words(query)) {
    const match = Math.max(bestMatch(word, titleWords), 0.7 * bestMatch(word, contextWords));
    // "concert" in "kendrick lamar concert" says what kind of thing it is; it needn't be in the name.
    if (match === 0 && GENERIC.has(word)) continue;
    found += weight(word) * (GENERIC.has(word) ? 1 : match);
    total += weight(word);
  }
  if (total === 0) return 0;

  const typed = words(query);
  const matched = titleWords.filter((word) => typed.some((t) => wordMatch(t, word) > 0));
  const sum = (list: string[]) => list.reduce((all, word) => all + weight(word), 0);
  return Math.min(0.99, 0.75 * (found / total) + 0.25 * (sum(matched) / sum(titleWords)));
}

const KIND_WORDS: [Category[], RegExp][] = [
  [['GAMES'], /\b(video ?game|board ?game|playthrough|ps5|xbox|nintendo|switch|steam|co ?op|beat)\b/],
  [['BOOKS'], /\b(read|reading|reread|book|novel|manga|comic|audiobook)\b/],
  // People say it about books first, and about shows least surprisingly of all with "watched".
  [['BOOKS', 'GAMES'], /\bfinished\b/],
  [['FOOD'], /\b(ate|eat|eating|dinner|lunch|brunch|breakfast|restaurant|tacos?|pizza|sushi|ramen|bbq|omakase|cafe|bakery|bar|brewery|drinks|deli|diner|burger)\b/],
  [['MUSIC'], /\b(concert|gig|festival|rave|dj|orchestra|symphony|band|album|song|listened|ep|mixtape)\b/],
  [['STAGE'], /\b(musical|broadway|play|theat(?:re|er)|movie|film|premiere|comedy|stand ?up|opera|ballet|circus|tv|series|episode|binged|anime|cinema|imax)\b/],
  [['SPORTS'], /\b(match|finals?|playoffs?|marathon|race|tournament|grand prix|world cup|super bowl|stadium|vs|ski|skiing|surf|surfing|skydiving|ufc|wrestlemania)\b/],
  [['OUTDOORS'], /\b(hik(?:e|ed|ing)|climb(?:ed|ing)?|summit|trail|camp(?:ed|ing)?|beach|lake|mountain|canyon|waterfall|kayak(?:ed|ing)?|scuba|snorkel(?:ed|ing)?|national park)\b/],
  [['PLACES'], /\b(museum|trip|visited|city|castle|temple|zoo|aquarium|disneyland|landmark|gallery)\b/],
  // Said about more than one kind of thing, so these only rule the others out.
  [['SPORTS', 'GAMES'], /\b(game|games|played|playing)\b/],
  [['STAGE', 'SPORTS'], /\b(watched|watching)\b/],
  [['MUSIC', 'STAGE'], /\b(show|tour|live)\b/],
];

/** Kinds the wording points to, most likely first. Empty when it could be anything. */
export function kindsMentioned(text: string): Category[] {
  const normalized = normalize(text);
  return KIND_WORDS.find(([, pattern]) => pattern.test(normalized))?.[0] ?? [];
}

/** Best guess at a category from the user's own wording. */
export function guessCategory(text: string): Category {
  return kindsMentioned(text)[0] ?? 'OTHER';
}
