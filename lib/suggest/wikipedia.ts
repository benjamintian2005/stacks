import type { Category } from '@/lib/categories';
import type { Suggestion } from './types';
import { guessCategory, keywords, scoreText, yearsIn } from './text';

export type WikiPage = { id: number; title: string; description: string | null };

/** Articles about a thing rather than the thing itself, and things you can't go and do. */
const SKIP_TITLE =
  /^(list|lists|impact|timeline|outline|index|history|cultural impact) of\b|discography|videography|filmography|\bepisodes?\b|squads?$|qualification|qualifying|rivalry|brawl| at the \d{4}|\bseasons?$|soundtrack|\((album|song|ep|novel|book|tv series|surname|disambiguation)\)/i;
const SKIP_DESCRIPTION =
  /topics referred to|disambiguation|surname|given name|wikimedia|\b(album|song|single|ep) by\b|\balbum of\b|book\b|novel|magazine|newspaper|\bcompany\b|television (series|season|program)|tv series|video game|^matches of|delegation/i;

const PERFORMER = /\b(singer|rapper|band|musicians?|dj|disc jockey|songwriter|duo|trio|orchestra|girl group|boy band|record producer|pianist|violinist)\b/i;
const COMEDIAN = /\bcomedian\b/i;
const PERSON = /\bborn\b|\(\d{4}[–-]\d{4}\)|\b(politician|actor|actress|footballer|player|writer|author|poet|model|businessman|businesswoman|president|director)\b/i;
const SPORT =
  /football|soccer|basketball|baseball|tennis|hockey|golf|cricket|rugby|boxing|wrestling|martial arts|motorsport|racing|grand prix|marathon|\brace\b|olympic|athletic|\bsports?\b|tournament|championship|super bowl|esports/i;
const TEAM = /\b(team|club|franchise)\b/i;

const KINDS: [Category, RegExp][] = [
  ['MUSIC', /concert tour|concert residency|music festival|music and arts festival|\bconcerts?\b(?!.*film)|\bconcert hall\b/i],
  ['STAGE', /\bmusical\b|\bplay\b|\bopera\b|\bballet\b|\bfilms?\b|\bcircus\b|comedy (show|festival|club)|theat(re|er)/i],
  ['SPORTS', SPORT],
  ['FOOD', /restaurant|pizzeria|bakery|\bcaf[eé]\b|coffeehouse|\bbar\b|brewery|winery|\bdiner\b|\bdelicatessen\b|food (hall|market)/i],
  [
    'OUTDOORS',
    /mountain|\bpeak\b|volcano|national park|state park|national monument|seashore|\btrail\b|\bbeach\b|\blake\b|waterfall|canyon|glacier|rock formation|\bforest\b|nature reserve|\bcaves?\b|\bvalley\b|\bdesert\b|\breef\b|\bislands?\b/i,
  ],
  [
    'PLACES',
    /museum|\bcity\b|\btown\b|capital|country|landmark|stadium|arena|\bpark\b|\bzoo\b|aquarium|temple|church|cathedral|mosque|castle|palace|tower|skyscraper|bridge|monument|square|neighbou?rhood|building|amusement|resort|borough|\bstate\b|province|village|municipality|ruins|archaeological|gallery|library/i,
  ],
  ['OTHER', /festival|\bevent\b|holiday|ceremony|convention|exhibition|parade|eclipse|\bexpo\b|conference|\bfair\b|carnival|celebration/i],
];

/** Turns an article into something you can say you did, or null when it isn't one. */
export function pageToExperience(page: WikiPage): Omit<Suggestion, 'score'> | null {
  const description = page.description ?? '';
  if (!description || SKIP_TITLE.test(page.title) || SKIP_DESCRIPTION.test(description)) return null;

  const base = { key: `wikipedia:${page.id}`, detail: description, source: 'wikipedia' as const };
  const name = page.title.replace(/ \([^)]*\)$/, '');

  if (PERFORMER.test(description)) return { ...base, title: `${name} live`, category: 'MUSIC' };
  if (COMEDIAN.test(description)) return { ...base, title: `${name} live`, category: 'STAGE' };
  if (PERSON.test(description)) return null;
  if (TEAM.test(description) && SPORT.test(description)) return { ...base, title: `${name} game`, category: 'SPORTS' };

  const category = KINDS.find(([, pattern]) => pattern.test(description))?.[0];
  if (!category) return null;

  const place = category === 'OUTDOORS' || category === 'PLACES' ? description.match(/\bin (?:the )?([A-Z].+)$/)?.[1] : undefined;
  return { ...base, title: name, category, location: place };
}

const MAX_RESULTS = 10;

/**
 * Wikipedia's own search-box endpoint. It is called from the browser, not our server: it allows that,
 * it is cached and forgives typos, and its rate limit then counts per person instead of all users
 * sharing one server's limit.
 */
export async function searchWikipedia(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  const url = new URL('https://en.wikipedia.org/w/rest.php/v1/search/title');
  url.search = new URLSearchParams({ q: keywords(query).join(' '), limit: String(MAX_RESULTS) }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}`);
  const { pages } = (await response.json()) as { pages: WikiPage[] };
  return scorePages(query, pages);
}

export function scorePages(query: string, pages: WikiPage[]): Suggestion[] {
  const years = yearsIn(query);
  const hint = guessCategory(query);

  return pages.flatMap((page) => {
    const experience = pageToExperience(page);
    if (!experience) return [];

    const name = page.title.replace(/ \([^)]*\)$/, '');
    let score = scoreText(query, name, experience.detail);
    // People say "Knicks", not "New York Knicks".
    if (experience.title === `${name} game`) score = Math.max(score, 0.97 * scoreText(query, name.split(' ').at(-1)!));

    const itsYears = yearsIn(page.title);
    if (years.length > 0 && itsYears.length > 0 && !years.some((year) => itsYears.includes(year))) score *= 0.4;
    // "hamilton broadway" is the show, not the city.
    if (hint !== 'OTHER' && hint !== experience.category) score *= 0.9;

    return [{ ...experience, score }];
  });
}
