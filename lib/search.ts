import { getDb } from './db';
import { findPeople, type Person } from './people';
import type { Thing } from './things';

/** People by username or name, the ones you follow first. Without a query, the newest ones. */
export async function searchPeople(userId: string, query: string, take = 10): Promise<Person[]> {
  const text = query.replace(/^@/, '').trim();
  const people = await findPeople(userId, {
    where: {
      id: { not: userId },
      ...(text && {
        OR: [
          { username: { contains: text, mode: 'insensitive' as const } },
          { displayName: { contains: text, mode: 'insensitive' as const } },
        ],
      }),
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return (text ? people.sort((a, b) => Number(b.isFollowed) - Number(a.isFollowed)) : people).slice(0, take);
}

/** What most people logged, for the search page before anything is typed. */
export async function popularThings(limit = 10): Promise<Thing[]> {
  const top = await getDb().$queryRaw<{ key: string }[]>`
    SELECT "catalogKey" AS key FROM "Experience" e JOIN "Profile" p ON p."id" = e."userId" AND p."suspendedAt" IS NULL
    WHERE "catalogKey" IS NOT NULL GROUP BY "catalogKey" ORDER BY count(DISTINCT "userId") DESC, max(e."createdAt") DESC LIMIT ${limit}`;
  const things = await getDb().thing.findMany({ where: { key: { in: top.map(({ key }) => key) } } });
  return top.flatMap(({ key }) => things.find((thing) => thing.key === key) ?? []);
}
