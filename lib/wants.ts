import type { Category } from './categories';
import { getDb } from './db';
import { visibleTo } from './safety';
import { averages } from './things';
import { planName } from './suggest/wish';

export type Wanted = {
  key: string;
  /** "Skydiving", "Build a treehouse" */
  name: string;
  title: string;
  detail: string;
  verb: string | null;
  category: Category;
  imageUrl: string | null;
  location: string | null;
  /** How many people did it already. */
  people: number;
  /** How many want to, besides the person looking and the one whose list it is. */
  others: number;
  /** Whether the person looking has it on their list, or null when they did it already. */
  mine: boolean | null;
};

/** For each of these things: true or false for on your list or not, null if you did it already. */
export async function wantsAmong(userId: string, keys: string[]): Promise<Map<string, boolean | null>> {
  if (keys.length === 0) return new Map();
  const [wants, done] = await Promise.all([
    getDb().want.findMany({ where: { userId, key: { in: keys } }, select: { key: true } }),
    getDb().experience.findMany({ where: { userId, catalogKey: { in: keys } }, distinct: ['catalogKey'], select: { catalogKey: true } }),
  ]);
  const wanted = new Set(wants.map(({ key }) => key));
  const did = new Set(done.map(({ catalogKey }) => catalogKey));
  return new Map(keys.map((key) => [key, wanted.has(key) ? true : did.has(key) ? null : false]));
}

/** Someone's want to do list, newest first, as `viewerId` sees it. */
export async function wantsOf(profileId: string, viewerId: string): Promise<Wanted[]> {
  const wants = await getDb().want.findMany({ where: { userId: profileId }, orderBy: { createdAt: 'desc' }, take: 200 });
  const keys = wants.map(({ key }) => key);
  const [things, counts, mine, others] = await Promise.all([
    getDb().thing.findMany({ where: { key: { in: keys } }, select: { key: true, title: true, detail: true, verb: true, category: true, imageUrl: true } }),
    averages(keys),
    wantsAmong(viewerId, keys),
    getDb().want.groupBy({ by: ['key'], where: { key: { in: keys }, userId: { notIn: [profileId, viewerId] }, user: visibleTo(viewerId) }, _count: true }),
  ]);
  const alsoWant = new Map(others.map(({ key, _count }) => [key, _count]));
  const byKey = new Map(things.map((thing) => [thing.key, thing]));
  return wants.flatMap(({ key, location }) => {
    const thing = byKey.get(key);
    return thing ? [{ ...thing, name: planName(key, thing.title), location, people: counts.get(key)?.people ?? 0, others: alsoWant.get(key) ?? 0, mine: mine.get(key) ?? null }] : [];
  });
}

/** Who wants to do this, the people you follow first, as `viewer` sees them. */
export async function wantersOf(key: string, viewer: string, following: string[], among?: string[]) {
  const where = { key, user: visibleTo(viewer), ...(among && { userId: { in: among } }) };
  const user = { select: { id: true, username: true, displayName: true, avatarUrl: true } };
  const [count, followed, newest] = await Promise.all([
    getDb().want.count({ where }),
    getDb().want.findMany({ where: { AND: [where, { userId: { in: following } }] }, take: 6, orderBy: { createdAt: 'desc' }, select: { user } }),
    getDb().want.findMany({ where, take: 6, orderBy: { createdAt: 'desc' }, select: { user } }),
  ]);
  const people = [...followed, ...newest].map((want) => want.user).filter((person, i, all) => all.findIndex(({ id }) => id === person.id) === i);
  return { count, people: people.slice(0, 6) };
}
