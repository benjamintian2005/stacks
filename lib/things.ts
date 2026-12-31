import { after } from 'next/server';
import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { REACTIONS, type Reaction } from './ranking';
import type { Category } from './categories';
import { today } from './dates';
import { activityByKey, searchActivities } from './suggest/activities';
import { wholeTourKey } from './suggest/link';
import { parseQuery } from './suggest/query';
import { scoreText, words } from './suggest/text';
import type { Suggestion } from './suggest/types';
import { didKey, isActivity } from './suggest/verbs';
import { pageToExperience } from './suggest/wikipedia';

/** Something with a known identity, whether or not anybody has logged it yet. */
export type Thing = {
  key: string;
  title: string;
  detail: string;
  /** Only for things people do, see lib/suggest/verbs.ts. */
  verb: string | null;
  category: Category;
  date: string | null;
  location: string | null;
  imageUrl: string | null;
  about: string | null;
  /** Only for things people do: the AI said it passes the tests in lib/suggest/stackable.ts. */
  passed: boolean;
};

/** Suggested to others: it has a name of its own, is in the word bank, or the AI let it through. */
export const isStackable = ({ key, passed }: Pick<Thing, 'key' | 'passed'>) => !isActivity(key) || passed || activityByKey(key) !== undefined;

/** How many people did it, and their average score. Null when none of them ranked it. */
export type Average = { people: number; score: number | null };

const thingSelect = {
  key: true, title: true, detail: true, verb: true, category: true, date: true, location: true, imageUrl: true, about: true, passed: true,
} satisfies Prisma.ThingSelect;

/** "wikipedia:123" is an article, "wikipedia:123:2025-05-09" one night of the tour that article is about. */
const articleId = (key: string) => key.match(/^wikipedia:(\d+)(?::|$)/)?.[1] ?? null;
export const articleUrl = (key: string) => (articleId(key) ? `https://en.wikipedia.org/?curid=${articleId(key)}` : null);

/** LIKE pattern for every single night of a tour. */
const nightsOf = (key: string) => `${key.replace(/[\\%_]/g, '\\$&')}:%`;

async function askWikipedia(key: string): Promise<Partial<Thing>> {
  const id = articleId(key);
  if (!id) return {};
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', pageids: id, prop: 'pageimages|description|extracts', pithumbsize: '330', exintro: '1', explaintext: '1', exsentences: '3',
    format: 'json', formatversion: '2',
  }).toString();
  const response = await fetch(url, { headers: { 'User-Agent': 'experience-log/1.0' }, signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}`);
  const data = (await response.json()) as {
    query?: { pages?: { pageid?: number; title: string; description?: string; extract?: string; thumbnail?: { source: string } }[] };
  };
  const page = data.query?.pages?.[0];
  if (!page?.pageid) return {};
  // Only freely licensed pictures come back here, so most film posters are missing.
  const extras = { imageUrl: page.thumbnail?.source ?? null, about: page.extract?.trim() || null };
  const known = pageToExperience({ id: page.pageid, key: page.title, title: page.title, description: page.description ?? null });
  // One night has its own title and date; the article only knows the tour.
  if (!known || wholeTourKey(key)) return extras;
  return { ...extras, title: known.title, detail: known.detail, category: known.category, location: known.location ?? null };
}

/** Adds the picture and text, and replaces whatever name came from the browser with Wikipedia's own. */
export async function completeThing(key: string): Promise<void> {
  if (!articleId(key)) return;
  try {
    await getDb().thing.updateMany({ where: { key }, data: { ...(await askWikipedia(key)), checkedAt: new Date() } });
  } catch (error) {
    // The page works without it, and the next visit tries again.
    console.warn('Could not look up', key, error);
  }
}

/**
 * Makes sure there is a page for this and returns its key. The first one to bring it up sets it up; after that
 * the row is only ever updated from Wikipedia. Things people do are named by their words, so those decide the
 * page, whatever key the browser sent. Where someone went skydiving belongs to them, not to skydiving.
 */
export async function saveThing(thing: Omit<Thing, 'imageUrl' | 'about'>): Promise<string> {
  const { title, category, verb } = thing;
  const data = isActivity(thing.key) ? { key: didKey(title), title, category, verb, passed: thing.passed } : { ...thing, verb: null, passed: false };
  const { count } = await getDb().thing.createMany({ data: [data], skipDuplicates: true });
  // The first person may have added it while the AI was out of reach.
  if (count === 0 && data.passed) await getDb().thing.updateMany({ where: { key: data.key, passed: false }, data: { passed: true } });
  after(() => completeThing(data.key));
  return data.key;
}

/** Our own list knows the common things people do, even before anybody has done them here. */
function listed(key: string): Suggestion | null {
  const activity = activityByKey(key);
  return activity ? { ...activity, title: activity.name, detail: '', source: 'activity', score: 1 } : null;
}

/** Looks a thing up in our own table, then on Wikipedia, then trusts the link that led here. */
export async function getThing(key: string, fromLink: Suggestion | null): Promise<Thing | null> {
  const stored = await getDb().thing.findUnique({ where: { key }, select: { ...thingSelect, checkedAt: true } });
  if (stored) {
    if (stored.checkedAt || !articleId(key)) return stored;
    await completeThing(key);
    return getDb().thing.findUnique({ where: { key }, select: thingSelect });
  }
  const link = fromLink?.key === key ? fromLink : listed(key);
  const found = await askWikipedia(key).catch((): Partial<Thing> => ({}));
  const title = found.title ?? link?.title;
  const category = found.category ?? link?.category;
  if (!title || !category) return null;
  return {
    key, title, category,
    detail: found.detail ?? link?.detail ?? '',
    verb: link?.verb ?? null,
    date: link?.date ?? null,
    location: found.location ?? link?.location ?? null,
    imageUrl: found.imageUrl ?? null,
    about: found.about ?? null,
    passed: false,
  };
}

/** Head counts and average scores by key. Everyone counts once, however often they logged it, unless they are suspended. `among` limits it to those people. */
export async function averages(keys: string[], among?: string[]): Promise<Map<string, Average>> {
  if (keys.length === 0 || among?.length === 0) return new Map();
  const people = among ?? null;
  const rows = await getDb().$queryRaw<{ key: string; people: number; score: number | null }[]>`
    SELECT key, count(*)::int AS people, round(avg(score)::numeric, 1)::float8 AS score
    FROM (
      SELECT e."catalogKey" AS key, avg(e."score") AS score
      FROM "Experience" e JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL
      WHERE e."catalogKey" = ANY(${keys}::text[]) AND (${people}::text[] IS NULL OR e."userId" = ANY(${people}::text[]))
      GROUP BY e."catalogKey", e."userId"
    ) AS one_each
    GROUP BY key`;
  return new Map(rows.map(({ key, ...average }) => [key, average]));
}

/**
 * The same for one thing, counting every single night of a tour towards the tour.
 * Don't build these queries out of Prisma.sql pieces: Next bundles Prisma more than once, and one copy
 * doesn't recognise the other's pieces. It works in the tests and fails in the app.
 */
export async function averageOf(key: string, among?: string[]): Promise<Average | null> {
  const nights = nightsOf(key);
  if (among?.length === 0) return null;
  const people = among ?? null;
  const [row] = await getDb().$queryRaw<{ people: number; score: number | null }[]>`
    SELECT count(*)::int AS people, round(avg(score)::numeric, 1)::float8 AS score
    FROM (SELECT avg(e."score") AS score FROM "Experience" e JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL WHERE (e."catalogKey" = ${key} OR e."catalogKey" LIKE ${nights}) AND (${people}::text[] IS NULL OR e."userId" = ANY(${people}::text[])) GROUP BY e."userId") AS one_each`;
  return row && row.people > 0 ? { people: row.people, score: row.score } : null;
}

export type TrackRecord = { reactions: Record<Reaction, number>; won: number; lost: number };

/** How it went down: who liked it, and how often it was picked over something else. */
export async function recordOf(key: string): Promise<TrackRecord> {
  const nights = nightsOf(key);
  const [reactions, [matchups]] = await Promise.all([
    getDb().$queryRaw<{ reaction: Reaction; count: number }[]>`
      SELECT e."reaction"::text AS reaction, count(*)::int AS count FROM "Experience" e JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL
      WHERE (e."catalogKey" = ${key} OR e."catalogKey" LIKE ${nights}) AND e."reaction" IS NOT NULL GROUP BY e."reaction"`,
    getDb().$queryRaw<{ won: number; lost: number }[]>`
      SELECT
        (SELECT count(*)::int FROM "Matchup" m JOIN "Experience" e ON e."id" = m."winnerId" JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL WHERE (e."catalogKey" = ${key} OR e."catalogKey" LIKE ${nights})) AS won,
        (SELECT count(*)::int FROM "Matchup" m JOIN "Experience" e ON e."id" = m."loserId" JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL WHERE (e."catalogKey" = ${key} OR e."catalogKey" LIKE ${nights})) AS lost`,
  ]);
  const counts = Object.fromEntries(REACTIONS.map((r) => [r, reactions.find((row) => row.reaction === r)?.count ?? 0]));
  return { reactions: counts as Record<Reaction, number>, ...matchups };
}

/** Pictures for a list of posts or ranking rows. */
export async function picturesFor(keys: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(keys.flatMap((key) => key ?? []))];
  if (wanted.length === 0) return new Map();
  const things = await getDb().thing.findMany({ where: { key: { in: wanted }, imageUrl: { not: null } }, select: { key: true, imageUrl: true } });
  return new Map(things.map(({ key, imageUrl }) => [key, imageUrl!]));
}

const FITS = 0.55;

/** Things somebody has logged that match these words, best match first. Typos are fine in all but the first letters. */
export async function searchThings(query: string, limit = 8): Promise<{ thing: Thing; score: number }[]> {
  // "went hiking mission peak last week" is about "mission peak".
  const parsed = parseQuery(query, today());
  const { core, subject } = parsed;
  const wanted = words(core).filter((word) => word.length >= 3);
  // "jumped out of a plane" shares no word with skydiving, but our own list knows they are the same.
  const known = new Map(searchActivities(parsed).filter(({ score }) => score >= 0.85).map(({ key, score }) => [key!, score]));
  if (wanted.length === 0 && known.size === 0) return [];
  const found = await getDb().thing.findMany({
    where: { OR: [{ key: { in: [...known.keys()] } }, ...wanted.map((word) => ({ title: { contains: word.slice(0, 4), mode: 'insensitive' as const } }))] },
    select: thingSelect,
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return found
    .map((thing) => {
      const about = `${thing.detail} ${thing.location ?? ''} ${thing.date ?? ''}`;
      return { thing, score: Math.max(known.get(thing.key) ?? 0, ...[query, core, subject].map((wording) => scoreText(wording, thing.title, about))) };
    })
    .filter(({ score }) => score >= FITS)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Where people did it, most common first. "Monterey, California" and "monterey" are one place. */
export async function placesOf(key: string, limit = 8): Promise<{ place: string; people: number }[]> {
  return getDb().$queryRaw<{ place: string; people: number }[]>`
    SELECT max(trim(split_part("location", ',', 1))) AS place, count(DISTINCT "userId")::int AS people
    FROM "Experience" e JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL WHERE "catalogKey" = ${key} AND trim("location") <> ''
    GROUP BY lower(trim(split_part("location", ',', 1)))
    ORDER BY people DESC, place LIMIT ${limit}`;
}
