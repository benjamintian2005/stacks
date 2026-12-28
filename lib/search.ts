import { CATEGORY_LABEL } from './categories';
import { getDb } from './db';
import { bestFirst, slabSelect, type Slab } from './stack';
import { normalize, scoreText, words } from './suggest/text';

const FITS = 0.55;

export type Person = { id: string; username: string; displayName: string | null; logged: number; isFollowed: boolean };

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
      _count: { select: { experiences: true } },
      followers: { where: { followerId: userId }, select: { followerId: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  return people.map(({ _count, followers, ...person }) => ({ ...person, logged: _count.experiences, isFollowed: followers.length > 0 }));
}

/** Your own entries, forgiving typos, with their place in your stack. */
export async function searchOwn(userId: string, query: string): Promise<{ slabs: Slab[]; places: Map<string, number> }> {
  const all = await getDb().experience.findMany({ where: { userId }, select: slabSelect, orderBy: bestFirst });
  const places = new Map(all.filter((slab) => slab.rankOrder !== null).map((slab, i) => [slab.id, i + 1]));
  const wanted = normalize(query);
  const slabs = all
    .map((slab) => {
      const about = `${slab.location ?? ''} ${CATEGORY_LABEL[slab.category]}`;
      const contains = wanted !== '' && normalize(`${slab.title} ${about}`).includes(wanted);
      return { slab, score: Math.max(contains ? FITS : 0, scoreText(query, slab.title, about)) };
    })
    .filter(({ score }) => score >= FITS)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ slab }) => slab);
  return { slabs, places };
}

/**
 * What other people logged. Only things with a known name, such as a film or a match: words someone
 * wrote themselves ("Dan's birthday") stay on their own profile.
 */
export async function searchOthers(userId: string, query: string): Promise<{ slabs: Slab[]; authors: Map<string, string> }> {
  const wanted = words(query);
  if (wanted.length === 0) return { slabs: [], authors: new Map() };
  const found = await getDb().experience.findMany({
    where: {
      userId: { not: userId },
      catalogKey: { not: null },
      AND: wanted.map((word) => ({ title: { contains: word, mode: 'insensitive' as const } })),
    },
    select: { ...slabSelect, user: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  return { slabs: found, authors: new Map(found.map((slab) => [slab.id, slab.user.username])) };
}
