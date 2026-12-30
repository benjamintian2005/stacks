import type { Category } from '@/lib/categories';
import type { Query } from './query';
import { kindsMentioned, keywords, normalize, placeLabel, scoreText, words, wordMatch, yearsIn } from './text';
import type { Suggestion } from './types';

export type WikiPage = { id: number; key: string; title: string; description: string | null };

/** Articles about a thing rather than the thing itself. */
const SKIP_TITLE =
  /^(list|lists|impact|timeline|outline|index|history|cultural impact|public image|personal life|development|production|reception|characters|music|songs) (of|in)\b|discography|videography|filmography|\bepisodes?\b|squads?$|qualification|qualifying|rivalry|brawl| at the \d{4}|\d{4}\S* .*\bseasons?$|\((surname|disambiguation|given name|character|franchise)\)/i;
const SKIP_DESCRIPTION =
  /topics referred to|disambiguation|surname|given name|wikimedia|\bcompany\b|magazine|newspaper|^matches of|delegation|fictional character|character (in|from)|\bidiom\b|\bepisode of\b|media franchise/i;

const BORN = /\bborn\b|\(\d{4}[–-]\d{4}\)/i;
const PERFORMER = /\b(singer|rapper|(?:rock|pop|metal|punk|indie|folk|jazz|music|musical|electronic|country|hip hop|r&b|soul|boy|girl|alternative) (?:band|group|duo|trio|collective)|band|musicians?|dj|disc jockey|songwriter|orchestra|record producer|pianist|violinist|(?:synth-pop|k-pop|electronic|musical) duo)\b/i;
const COMEDIAN = /\bcomedian\b/i;
const PERSON = /\b(politician|actor|actress|footballer|player|writer|author|poet|novelist|model|businessman|businesswoman|president|director|coach|athlete|wrestler|boxer|driver)\b/i;
/** "American film and television composer": about a person, whatever else it mentions. */
const ENDS_AS_PERSON =
  /\b(composer|producer|filmmaker|screenwriter|actor|actress|writer|author|novelist|playwright|director|journalist|critic|player|coach|politician|presenter|host|artist|cartoonist|animator)s?(?: \(.*\))?$/i;
const SPORT =
  /football|soccer|basketball|baseball|tennis|hockey|golf|cricket|rugby|boxing|wrestling|martial arts|motorsport|racing|grand prix|marathon|\brace\b|olympic|athletic|\bsports?\b|tournament|championship|super bowl|esports/i;
const TEAM = /\b(team|club|franchise)\b/i;
const SONG = /\b(song|single)\b.* by\b/i;
/** Made from something better known that has the same name. */
const SPIN_OFF = /\b(soundtrack|film score|cast recording|album of the|halftime show)\b|^season of/i;

const MEDIA: [Category, RegExp][] = [
  ['GAMES', /\b(video|board|card|computer|arcade|mobile|role-playing|tabletop) game\b/i],
  ['MUSIC', /\b(album|ep|mixtape|extended play|soundtrack|song|single)\b.* by\b|\b(studio|live|compilation) album\b/i],
  ['STAGE', /television|\btv\b|\bsitcom\b|miniseries|web series|streaming series|\banime\b|\bfilms?\b/i],
  ['BOOKS', /\b(novels?|novella|book|memoir|manga|comics?|comic book|graphic novel|short story|autobiography|biography|light novel|poem)\b/i],
];

const KINDS: [Category, RegExp][] = [
  ['MUSIC', /concert tour|concert residency|music festival|music and arts festival|\bconcerts?\b|\bconcert hall\b|\btour by\b/i],
  ['STAGE', /\bmusical\b|\bplay\b|\bopera\b|\bballet\b|\bcircus\b|comedy (show|festival|club)|theat(re|er)|immersive|magic show/i],
  ['SPORTS', SPORT],
  ['FOOD', /restaurant|pizzeria|bakery|\bcaf[eé]\b|coffeehouse|\bbar\b|brewery|winery|\bdiner\b|\bdeli(?:catessen)?\b|food (hall|market)|steakhouse|fast[- ]food/i],
  // Before places, because an event's description also names its city.
  ['OTHER', /festival|\bevent\b(?! (?:venue|cent))|holiday|ceremony|\bconvention\b(?! cent)|parade|eclipse|\bexpo\b|\bconference\b(?! cent)|\bfair\b|carnival|celebration|\bgala\b/i],
  [
    'OUTDOORS',
    /mountain|\bpeak\b|volcano|(?:national|state|regional|provincial|public|county) park\b|open space|preserve\b|national monument|seashore|\btrail\b|\bbeach\b|\blake\b|waterfall|canyon|glacier|rock formation|\bforest\b|nature reserve|\bcaves?\b|\bvalley\b|\bdesert\b|\breef\b|\bislands?\b|hiking|ski (area|resort)/i,
  ],
  [
    'PLACES',
    /museum|\bcity\b|\btown\b|capital|country|landmark|stadium|arena|\bpark\b|\bzoo\b|aquarium|temple|church|cathedral|mosque|castle|palace|tower|skyscraper|bridge|monument|square|neighbou?rhood|building|amusement|resort|borough|\bstate\b|province|village|municipality|ruins|archaeological|gallery|library|roller coaster|observation deck/i,
  ],
];

/** Turns an article into something you can say you did, or null when it isn't one. */
export function pageToExperience(page: WikiPage): (Omit<Suggestion, 'score'> & { performer?: string }) | null {
  const description = page.description ?? '';
  if (!description || SKIP_TITLE.test(page.title) || SKIP_DESCRIPTION.test(description)) return null;

  const base = { key: `wikipedia:${page.id}`, detail: description, source: 'wikipedia' as const };
  const name = page.title.replace(/ \([^)]*\)$/, '');

  // Not the "(2021–2025)" in BORN: series have run years just like people have lifespans.
  if (!/\bborn\b/i.test(description) && !ENDS_AS_PERSON.test(description)) {
    const media = MEDIA.find(([, pattern]) => pattern.test(description))?.[0];
    if (media) return { ...base, title: name, category: media };
  }
  if (PERFORMER.test(description) && !/concert tour|festival/i.test(description)) {
    return { ...base, title: `${name} live`, category: 'MUSIC', performer: name };
  }
  if (COMEDIAN.test(description)) return { ...base, title: `${name} live`, category: 'STAGE' };
  if (BORN.test(description) || ENDS_AS_PERSON.test(description) || PERSON.test(description)) return null;
  if (TEAM.test(description) && SPORT.test(description)) return { ...base, title: `${name} game`, category: 'SPORTS' };

  const category = KINDS.find(([, pattern]) => pattern.test(description))?.[0];
  if (!category) return null;

  const place = category === 'OUTDOORS' || category === 'PLACES' ? description.match(/\bin (?:the )?([A-Z].+)$/)?.[1] : undefined;
  return { ...base, title: name, category, location: place };
}

/**
 * Wikipedia's own search endpoints. They are called from the browser, not our server: that is
 * allowed, answers are cached, and the rate limit then counts per person instead of all users
 * sharing one server's limit. "title" is the search box and forgives typos; "page" reads whole articles.
 */
export async function fetchPages(kind: 'title' | 'page', terms: string, signal: AbortSignal): Promise<WikiPage[]> {
  const url = new URL(`https://en.wikipedia.org/w/rest.php/v1/search/${kind}`);
  url.search = new URLSearchParams({ q: terms, limit: kind === 'title' ? '10' : '20' }).toString();
  const cached = answers.get(url.href);
  if (cached) return cached;
  const { pages } = (await (await askWikipedia(url, signal)).json()) as { pages: WikiPage[] };
  answers.set(url.href, pages);
  return pages;
}

const answers = new Map<string, WikiPage[]>();
let quietUntil = 0;

/** One door for every Wikipedia request, so that "too many requests" quiets all of them for a while. */
export async function askWikipedia(url: URL | string, signal: AbortSignal): Promise<Response> {
  if (Date.now() < quietUntil) throw new Error('Waiting before asking Wikipedia again');
  const response = await fetch(url, { signal });
  if (response.status === 429) {
    quietUntil = Date.now() + Math.min(Number(response.headers.get('retry-after')) || 10, 60) * 1000;
  }
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}`);
  return response;
}

export type ScoredPage = Suggestion & { performer?: string };

export function scorePages(query: Query, pages: WikiPage[]): ScoredPage[] {
  const years = yearsIn(query.full);

  return pages.flatMap((page, position) => {
    const experience = pageToExperience(page);
    if (!experience) return [];

    const name = page.title.replace(/ \([^)]*\)$/, '');
    const context = `${experience.detail} ${page.title}`;
    let score = Math.max(
      scoreText(query.full, name, context),
      scoreText(query.core, name, context),
      // "Joe's Pizza in New York" and "Kendrick Lamar at MetLife" name the place separately.
      query.place ? 0.97 * scoreText(query.subject, name, context) : 0,
    );
    // "billie eilish msg": an artist, then most likely where. Never sure enough to swap in unasked,
    // but enough to go and look for that night.
    if (experience.performer && normalize(query.core).startsWith(`${normalize(name)} `)) {
      score = Math.max(score, words(name).length > 1 ? 0.84 : 0.72);
    }
    // People say "Knicks", not "New York Knicks".
    const isTeam = experience.title === `${name} game`;
    if (isTeam) {
      score = Math.max(score, 0.97 * scoreText(query.core, name.split(' ').at(-1)!));
      // Real games, with a date, belong above "some Knicks game".
      score *= 0.9;
    }

    const itsYears = yearsIn(page.title);
    if (years.length > 0 && itsYears.length > 0 && !years.some((year) => itsYears.includes(year))) score *= 0.4;

    // "hamilton broadway" is the show, not the city. Words in the name itself don't count as a hint:
    // Squid Game is not a sport.
    const nameWords = words(name);
    const hint = kindsMentioned(words(query.full).filter((word) => !nameWords.some((w) => wordMatch(word, w) > 0)).join(' '));
    if (hint.length > 0 && !hint.includes(experience.category)) score *= 0.9;
    if (SONG.test(experience.detail)) score *= 0.93;
    if (SPIN_OFF.test(experience.detail)) score *= 0.88;

    // Wikipedia lists the best known first, which settles ties without hiding that there was one.
    score -= Math.min(position, 9) * 0.002;
    // With a place mentioned, that is where a performer was seen.
    const location = experience.location ?? (experience.performer && query.place ? placeLabel(query.place) : undefined);
    // A team page never says which game it was.
    return [{ ...experience, location, vague: isTeam, score }];
  });
}

/** Different ways to search for the same thing, best first. */
export function searchTerms(query: Query): string[] {
  const all = keywords(query.core);
  // As typed, then only who or what ("taylor swift"), then every word that matters.
  // Without an "at" or "in", the last word may still be the place: "billie eilish msg".
  const who = !query.place && all.length > 1 ? all.slice(0, -1) : keywords(query.subject);
  const options = [query.core, who.join(' '), all.join(' ')];
  const seen = new Set<string>();
  return options.filter((option) => {
    const key = normalize(option);
    if (key.length < 2 || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
