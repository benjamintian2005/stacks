import type { Category } from '@/lib/categories';

/** Words people wrap around the thing itself: "I went to the ... last night". */
const WRAPPING = new Set(
  (
    'i we my our me us went go going gone to the a an at in on of for with and from by it was were is ' +
    'saw see seen seeing watched watch watching attended attend visited visit visiting did do done got get ' +
    'had ate eat eating dinner lunch brunch breakfast played play hiked hike hiking climbed tried been being ' +
    'first last time night day today yesterday really finally trip'
  ).split(' '),
);

/** Words that say what kind of thing it was, without saying which one. */
const GENERIC = new Set('live game games match matches concert show gig vs v versus broadway musical movie film'.split(' '));

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function words(text: string): string[] {
  const normalized = normalize(text);
  return normalized ? normalized.split(' ') : [];
}

/** The words that carry meaning. Falls back to every word when none of them do. */
export function keywords(text: string): string[] {
  const all = words(text);
  const strong = all.filter((word) => !WRAPPING.has(word) && !GENERIC.has(word));
  return strong.length > 0 ? strong : all;
}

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
  if (typed.length >= 3 && target.startsWith(typed)) return 0.92;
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

/**
 * How well a known thing fits what was typed: mostly "are the typed words in it", partly "is it only
 * those words", so "eras tour" prefers The Eras Tour over The Eras Tour Book.
 */
export function scoreText(query: string, title: string, context = ''): number {
  const typed = keywords(query);
  if (typed.length === 0) return 0;
  const titleWords = keywords(title);
  const contextWords = words(context);

  const recall =
    typed.reduce((sum, word) => sum + Math.max(bestMatch(word, titleWords), 0.7 * bestMatch(word, contextWords)), 0) /
    typed.length;
  const precision = titleWords.filter((word) => typed.some((t) => wordMatch(t, word) > 0)).length / titleWords.length;

  return 0.75 * recall + 0.25 * precision;
}

const CATEGORY_HINTS: [Category, RegExp][] = [
  ['FOOD', /\b(ate|eat|eating|dinner|lunch|brunch|breakfast|restaurant|tacos?|pizza|sushi|ramen|bbq|omakase|cafe|bakery|bar|brewery)\b/],
  ['MUSIC', /\b(concert|gig|festival|rave|dj|tour|orchestra|symphony|band)\b/],
  ['SPORTS', /\b(game|match|finals?|playoffs?|marathon|race|tournament|grand prix|world cup|super bowl|stadium|vs|ski|skiing|surf|surfing|skydiving)\b/],
  ['STAGE', /\b(musical|broadway|play|theat(?:re|er)|movie|film|premiere|comedy|stand ?up|opera|ballet|circus)\b/],
  ['OUTDOORS', /\b(hik(?:e|ed|ing)|climb(?:ed|ing)?|summit|trail|camp(?:ed|ing)?|beach|lake|mountain|canyon|waterfall|kayak(?:ed|ing)?|scuba|snorkel(?:ed|ing)?|national park)\b/],
  ['PLACES', /\b(museum|trip|visited|city|castle|temple|zoo|aquarium|disneyland|landmark|gallery)\b/],
];

/** Best guess at a category from the user's own wording. */
export function guessCategory(text: string): Category {
  const normalized = normalize(text);
  return CATEGORY_HINTS.find(([, pattern]) => pattern.test(normalized))?.[0] ?? 'OTHER';
}
