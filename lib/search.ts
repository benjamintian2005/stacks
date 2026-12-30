import { CATEGORY_LABEL } from './categories';
import { getDb } from './db';
import { bestFirst, entrySelect, type Entry } from './stack';
import { normalize, scoreText } from './suggest/text';
import type { Thing } from './things';

const FITS = 0.55;

export type Person = { id: string; username: string; displayName: string | null; avatarUrl: string | null; logged: number; isFollowed: boolean };

/** People by username or name. Without a query, the newest ones. */
export async function searchPeople(userId: string, query: string): Promise<Person[]> {
  const text = query.replace(/^@/, '').trim();
  const people = await getDb().profile.findMany({
    where: {
      id: { not: userId },
      ...(text && {
        OR: [
          { username: { contains: text, mode: 'insensitive' as const } },
          { displayName: { contains: text, mode: 'insensitive' as const } },
        ],
      }),
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
      _count: { select: { experiences: true } },
      followers: { where: { followerId: userId }, select: { followerId: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  return people.map(({ _count, followers, ...person }) => ({ ...person, logged: _count.experiences, isFollowed: followers.length > 0 }));
}

/**
 * Your own entries that have no page of their own, because you described them yourself. Forgives typos.
 * Other people's own words are never searched: "Dan's birthday" stays on Dan's friend's profile.
 */
export async function searchOwnWords(userId: string, query: string): Promise<Entry[]> {
  const all = await getDb().experience.findMany({ where: { userId, catalogKey: null }, select: entrySelect, orderBy: bestFirst });
  const wanted = normalize(query);
  return all
    .map((entry) => {
      const about = `${entry.location ?? ''} ${CATEGORY_LABEL[entry.category]}`;
      const contains = wanted !== '' && normalize(`${entry.title} ${about}`).includes(wanted);
      return { entry, score: Math.max(contains ? FITS : 0, scoreText(query, entry.title, about)) };
    })
    .filter(({ score }) => score >= FITS)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ entry }) => entry);
}

/** What most people logged, for the search page before anything is typed. */
export async function popularThings(limit = 10): Promise<Thing[]> {
  const top = await getDb().$queryRaw<{ key: string }[]>`
    SELECT "catalogKey" AS key FROM "Experience" WHERE "catalogKey" IS NOT NULL
    GROUP BY "catalogKey" ORDER BY count(DISTINCT "userId") DESC, max("createdAt") DESC LIMIT ${limit}`;
  const things = await getDb().thing.findMany({ where: { key: { in: top.map(({ key }) => key) } } });
  return top.flatMap(({ key }) => things.find((thing) => thing.key === key) ?? []);
}
