// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { deleteExperience, logExperience, rateExperience, type LogExperienceInput } from '@/lib/actions/experiences';
import { placeExperience, recordMatchup, undoMatchup } from '@/lib/actions/matchups';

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

  it('moves an upset winner up, and undo puts it back', async () => {
    const id = await recordMatchup({ winnerId: await idOf('D'), loserId: await idOf('B') });
    expect(await stack()).toEqual(['A', 'D', 'B', 'C']);
    await undoMatchup(id!, null);
    expect(await stack()).toEqual(['A', 'B', 'C', 'D']);
    expect(await getDb().matchup.count()).toBe(0);
  });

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
    await recordMatchup({ winnerId: await idOf('B'), loserId: await idOf('D') });
    await deleteExperience(await idOf('D'));
    expect(await stack()).toEqual(['A', 'B', 'C']);
    expect(await getDb().matchup.count()).toBe(0);
  });

  it("can't touch someone else's stack", async () => {
    const [a, d] = [await idOf('A'), await idOf('D')];
    userId = 'other-user';
    expect(await recordMatchup({ winnerId: d, loserId: a })).toBeNull();
    await placeExperience(d, { aboveId: null, belowId: a }, []);
    expect(await rateExperience(d, 10)).toEqual({ error: "That experience doesn't exist any more" });
    await deleteExperience(d);
    expect(await stack('local-user')).toEqual(['A', 'B', 'C', 'D']);
  });
});
