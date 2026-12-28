// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { deleteExperience, logExperience, rateExperience, type LogExperienceInput } from '@/lib/actions/experiences';
import { placeExperience } from '@/lib/actions/matchups';
import { searchOthers, searchOwn, searchPeople } from '@/lib/search';

// The real server actions and migrations against a real, in-memory Postgres. Only sign-in and Next's
// navigation are stubbed.
let userId = 'local-user';
vi.mock('@/lib/auth', () => ({ requireUserId: async () => userId }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => {} }));

beforeAll(async () => {
  setDb(await openLocalDb('memory://'));
  await getDb().profile.create({ data: { id: 'other-user', username: 'other' } });
}, 30_000);

beforeEach(async () => {
  userId = 'local-user';
  await getDb().experience.deleteMany();
});

const entry = (title: string, rating: number | null): LogExperienceInput => ({
  title,
  rating,
  category: 'OTHER',
  catalogKey: null,
  description: '',
  location: '',
  experiencedAt: '2026-06-13',
  photoUrls: [],
});

const stack = async (user = userId) =>
  (await getDb().experience.findMany({ where: { userId: user, rankOrder: { not: null } }, orderBy: { rankOrder: 'asc' } })).map((e) => e.title);
const idOf = async (title: string) => (await getDb().experience.findFirstOrThrow({ where: { title } })).id;
const log = async (...items: [string, number | null][]) => {
  for (const [title, rating] of items) await logExperience(entry(title, rating));
};

describe('logging', () => {
  it('puts each rated experience where its rating belongs and leaves unrated ones out', async () => {
    await log(['Good', 7], ['Best', 10], ['Meh', 3], ['Later', null], ['Great', 9]);
    expect(await stack()).toEqual(['Best', 'Great', 'Good', 'Meh']);
  });

  it('refuses bad input', async () => {
    expect(await logExperience(entry('  ', 5))).toEqual({ error: 'Say what you did first' });
    expect((await logExperience(entry('Too good', 11))).error).toBeTruthy();
    expect((await logExperience({ ...entry('No date', 5), experiencedAt: '' })).error).toBe('Pick a date');
    expect(await stack()).toEqual([]);
  });
});

describe('matchups', () => {
  beforeEach(() => log(['A', 10], ['B', 8], ['C', 6], ['D', 4]));

  it('places something between its new neighbours and keeps the answers', async () => {
    const [a, b, d] = [await idOf('A'), await idOf('B'), await idOf('D')];
    await placeExperience(d, { aboveId: a, belowId: b }, [{ winnerId: d, loserId: b }, { winnerId: a, loserId: d }]);
    expect(await stack()).toEqual(['A', 'D', 'B', 'C']);
    expect(await getDb().matchup.count()).toBe(2);
    await placeExperience(d, { aboveId: await idOf('C'), belowId: null }, []);
    expect(await stack()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('re-rating moves it, and deleting takes its matchups along', async () => {
    await rateExperience(await idOf('D'), 9);
    expect(await stack()).toEqual(['A', 'D', 'B', 'C']);
    await placeExperience(await idOf('B'), { aboveId: await idOf('A'), belowId: await idOf('D') }, [
      { winnerId: await idOf('B'), loserId: await idOf('D') },
    ]);
    expect(await stack()).toEqual(['A', 'B', 'D', 'C']);
    await deleteExperience(await idOf('D'));
    expect(await stack()).toEqual(['A', 'B', 'C']);
    expect(await getDb().matchup.count()).toBe(0);
  });

  it("can't touch someone else's stack", async () => {
    const [a, d] = [await idOf('A'), await idOf('D')];
    userId = 'other-user';
    await placeExperience(d, { aboveId: null, belowId: a }, []);
    expect(await rateExperience(d, 10)).toEqual({ error: "That experience doesn't exist any more" });
    await deleteExperience(d);
    expect(await stack('local-user')).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('search', () => {
  beforeEach(async () => {
    await log(['Starship Troopers', 7], ["Dan's rooftop birthday", 9]);
    userId = 'other-user';
    await logExperience({ ...entry('It Takes Two', 8), category: 'GAMES', catalogKey: 'wikipedia:1' });
    await log(['Secret takes two', 5]);
    userId = 'local-user';
  });

  it('finds your own entries despite typos, with their rank', async () => {
    const { slabs, places } = await searchOwn('local-user', 'starship tropers');
    expect(slabs.map((slab) => slab.title)).toEqual(['Starship Troopers']);
    expect(places.get(slabs[0].id)).toBe(2);
    expect((await searchOwn('local-user', 'knicks')).slabs).toEqual([]);
  });

  it("shows known things others logged, but never their own wording", async () => {
    const { slabs, authors } = await searchOthers('local-user', 'takes two');
    expect(slabs.map((slab) => slab.title)).toEqual(['It Takes Two']);
    expect(authors.get(slabs[0].id)).toBe('other');
    expect((await searchOthers('other-user', 'birthday')).slabs).toEqual([]);
  });

  it('finds people by part of their name, but not yourself', async () => {
    expect(await searchPeople('local-user', '@OTH')).toMatchObject([{ username: 'other', logged: 2, isFollowed: false }]);
    expect(await searchPeople('local-user', 'me')).toEqual([]);
  });
});
