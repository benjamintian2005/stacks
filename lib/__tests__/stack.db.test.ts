// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { deleteExperience, logExperience, reactToExperience, type LogExperienceInput } from '@/lib/actions/experiences';
import { placeExperience } from '@/lib/actions/matchups';
import { setArea } from '@/lib/actions/profile';
import { addWant, removeWant, type WantInput } from '@/lib/actions/wants';
import { livesNear, peopleNear } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import type { Reaction } from '@/lib/ranking';
import { didKey } from '@/lib/suggest/verbs';
import { popularThings, searchPeople } from '@/lib/search';
import { averageOf, averages, completeThing, getThing, isStackable, crowdOf, placesOf, searchThings } from '@/lib/things';
import { wantersOf, wantsOf } from '@/lib/wants';

// The real server actions and migrations against a real, in-memory Postgres. Only sign-in, Next's
// navigation and Wikipedia are stubbed.
let userId = 'local-user';
vi.mock('@/lib/auth', () => ({ requireUserId: async () => userId }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => {} }));
vi.mock('next/server', () => ({ after: () => {} }));

const wikipedia = vi.fn();
vi.stubGlobal('fetch', wikipedia);

beforeAll(async () => {
  setDb(await openLocalDb('memory://'));
  await getDb().profile.createMany({ data: [{ id: 'other-user', username: 'other' }, { id: 'third-user', username: 'third' }] });
}, 30_000);

beforeEach(async () => {
  userId = 'local-user';
  wikipedia.mockReset().mockRejectedValue(new Error('offline'));
  await getDb().experience.deleteMany();
  await getDb().thing.deleteMany();
  await getDb().want.deleteMany();
});

const entry = (title: string, reaction: Reaction, extra: Partial<LogExperienceInput> = {}): LogExperienceInput => ({
  title, reaction, verb: '', category: 'OTHER', thing: null, description: '', location: '', experiencedAt: '2026-06-13', photoUrls: [], passed: false, ...extra,
});
const known = (key: string, title: string) => ({ thing: { key, title, detail: 'A thing', date: null } });

const stack = async (user = userId) =>
  (await getDb().experience.findMany({ where: { userId: user, reaction: { not: null } }, orderBy: { rankOrder: 'asc' } })).map((e) => [e.title, e.score]);
const order = async (user = userId) => (await stack(user)).map(([title]) => title);
const idOf = async (title: string) => (await getDb().experience.findFirstOrThrow({ where: { title } })).id;
const log = async (...items: [string, Reaction][]) => {
  for (const [title, reaction] of items) await logExperience(entry(title, reaction));
};
const as = async (user: string, run: () => Promise<unknown>) => {
  const before = userId;
  userId = user;
  await run();
  userId = before;
};

describe('logging', () => {
  it('orders by reaction and scores by place', async () => {
    await log(['Meh', 'FINE'], ['Awful', 'DISLIKED'], ['Great', 'LIKED']);
    expect(await stack()).toEqual([['Great', 8.4], ['Meh', 5], ['Awful', 1.7]]);
  });

  it('refuses bad input', async () => {
    expect(await logExperience(entry('  ', 'LIKED'))).toEqual({ error: 'Say what you did first' });
    expect(await logExperience(entry('No opinion', 'MAYBE' as Reaction))).toEqual({ error: 'Did you like it?' });
    expect((await logExperience(entry('No date', 'LIKED', { experiencedAt: '' }))).error).toBe('Pick a date');
    expect(await stack()).toEqual([]);
  });
});

describe('matchups', () => {
  beforeEach(async () => {
    await log(['A', 'LIKED'], ['B', 'LIKED'], ['C', 'LIKED'], ['X', 'DISLIKED']);
    const [a, b, c] = [await idOf('A'), await idOf('B'), await idOf('C')];
    await placeExperience(a, { aboveId: null, belowId: b }, []);
    await placeExperience(c, { aboveId: b, belowId: null }, []);
    expect(await order()).toEqual(['A', 'B', 'C', 'X']);
  });

  it('puts something between its new neighbours, says what it scored, and keeps the answers', async () => {
    const [a, b, c] = [await idOf('A'), await idOf('B'), await idOf('C')];
    const result = await placeExperience(c, { aboveId: null, belowId: a }, [{ winnerId: c, loserId: b }, { winnerId: c, loserId: a }]);
    expect(result).toEqual({ score: 9.5, place: 1, total: 4 });
    expect(await stack()).toEqual([['C', 9.5], ['A', 8.4], ['B', 7.3], ['X', 1.7]]);
    expect(await getDb().matchup.count()).toBe(2);
  });

  it('can never lift something disliked over something liked', async () => {
    await placeExperience(await idOf('X'), { aboveId: null, belowId: await idOf('A') }, []);
    expect(await order()).toEqual(['A', 'B', 'C', 'X']);
  });

  it('changing your mind moves it, and deleting closes the gap', async () => {
    await placeExperience(await idOf('A'), { aboveId: null, belowId: await idOf('B') }, [{ winnerId: await idOf('A'), loserId: await idOf('B') }]);
    await reactToExperience(await idOf('A'), 'DISLIKED');
    expect(await getDb().matchup.count()).toBe(0);
    expect((await order()).slice(0, 2)).toEqual(['B', 'C']);
    expect((await stack())[0]).toEqual(['B', 9.2]);
    await deleteExperience(await idOf('B'));
    expect((await stack())[0]).toEqual(['C', 8.4]);
  });

  it("can't touch someone else's stack", async () => {
    const [a, c] = [await idOf('A'), await idOf('C')];
    await as('other-user', async () => {
      expect(await placeExperience(c, { aboveId: null, belowId: a }, [])).toBeNull();
      expect(await reactToExperience(c, 'FINE')).toEqual({ error: "That experience doesn't exist any more" });
      await deleteExperience(c);
    });
    expect(await order()).toEqual(['A', 'B', 'C', 'X']);
  });
});

describe('known things', () => {
  const peak = known('wikipedia:5', 'Mission Peak');
  beforeEach(async () => {
    await logExperience(entry('Mission Peak', 'LIKED', peak)); // 8.4
    await as('other-user', () => logExperience(entry('Mission Peak', 'DISLIKED', peak))); // 1.7
    await as('third-user', async () => {
      await logExperience(entry('Mission Peak', 'FINE', peak));
      await logExperience(entry('Mission Peak', 'FINE', peak)); // twice, still one person: 5.0
      await logExperience(entry("Dan's rooftop birthday", 'LIKED'));
    });
  });

  it('average one score per person, for everyone or just some people', async () => {
    expect(await averageOf('wikipedia:5')).toEqual({ people: 3, score: 5 });
    expect(await averageOf('wikipedia:5', ['local-user', 'other-user'])).toEqual({ people: 2, score: 5.1 });
    expect(await averageOf('wikipedia:5', [])).toBeNull();
    expect(await averageOf('wikipedia:6')).toBeNull();
    expect((await averages(['wikipedia:5', 'wikipedia:6'])).get('wikipedia:5')).toEqual({ people: 3, score: 5 });
  });

  it('count every night of a tour towards the tour, but not towards a lookalike key', async () => {
    await logExperience(entry('Eras Tour', 'LIKED', known('wikipedia:7:2024-10-26', 'Eras Tour')));
    await as('other-user', () => logExperience(entry('Eras Tour', 'LIKED', known('wikipedia:7:2024-10-27', 'Eras Tour'))));
    await logExperience(entry('Else', 'LIKED', known('wikipedia:71', 'Else')));
    expect((await averageOf('wikipedia:7'))?.people).toBe(2);
    expect((await averageOf('wikipedia:7:2024-10-26'))?.people).toBe(1);
  });

  it('count the people who liked it, each once', async () => {
    await log(['Walk', 'LIKED']);
    const [mine, walk] = [(await getDb().experience.findFirstOrThrow({ where: { userId, catalogKey: 'wikipedia:5' } })).id, await idOf('Walk')];
    await placeExperience(mine, { aboveId: null, belowId: walk }, [{ winnerId: mine, loserId: walk }]);
    expect((await crowdOf('wikipedia:5')).liked).toBe(1);
    await logExperience(entry('Again', 'LIKED', known('wikipedia:5', 'Again')));
    expect((await crowdOf('wikipedia:5')).liked).toBe(1);
    expect((await crowdOf('wikipedia:999')).liked).toBe(0);
    expect(await getDb().matchup.findMany({ select: { winnerId: true, loserId: true } })).toContainEqual({ winnerId: mine, loserId: walk });
  });

  it('can be found by anyone, typos and own wording included', async () => {
    expect((await searchThings('mision peak')).map(({ thing }) => thing.title)).toEqual(['Mission Peak']);
    expect((await searchThings('went hiking mission peak yesterday'))[0]).toMatchObject({ score: 1 });
    expect((await searchThings('rooftop birthday')).map(({ thing }) => thing.key)).toEqual(['did:dan-rooftop-birthday']);
    expect((await popularThings()).map((thing) => thing.key)).toEqual(['wikipedia:5', 'did:dan-rooftop-birthday']);
  });

  it("take Wikipedia's name over whatever the browser sent, and survive Wikipedia being down", async () => {
    await completeThing('wikipedia:5');
    expect((await getThing('wikipedia:5', null))?.title).toBe('Mission Peak');
    wikipedia.mockResolvedValue(
      Response.json({ query: { pages: [{ pageid: 5, title: 'Mission Peak', description: 'Mountain in Alameda County, California', extract: 'A peak.', thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' } }] } }),
    );
    await getDb().thing.update({ where: { key: 'wikipedia:5' }, data: { title: 'Something rude' } });
    expect(await getThing('wikipedia:5', null)).toMatchObject({ title: 'Mission Peak', category: 'OUTDOORS', about: 'A peak.', imageUrl: 'https://upload.wikimedia.org/x.jpg' });
    expect(wikipedia).toHaveBeenCalledTimes(3);
    await getThing('wikipedia:5', null);
    expect(wikipedia).toHaveBeenCalledTimes(3);
  });

  it('have a page before anyone logs them, but only if something says what they are', async () => {
    const link = { key: 'game:nba:1', title: 'Knicks vs Celtics', detail: 'May 12', category: 'SPORTS' as const, source: 'games' as const, score: 1 };
    expect(await getThing('game:nba:1', link)).toMatchObject({ title: 'Knicks vs Celtics' });
    expect(await getThing('game:nba:2', link)).toBeNull();
    // Looking at a page doesn't create it.
    expect(await getDb().thing.count({ where: { key: { startsWith: 'game:' } } })).toBe(0);
  });
});

describe('things people do', () => {
  const skydive = (location: string, verb = 'went') => entry('skydiving', 'LIKED', { verb, location, category: 'OUTDOORS' });

  it('bring people together by name, wherever they did it', async () => {
    await logExperience(skydive('Monterey, California'));
    await as('other-user', () => logExperience({ ...skydive('monterey'), title: 'Skydiving' }));
    await as('third-user', () => logExperience(skydive('Oahu')));
    expect(await averageOf('did:skydiving')).toEqual({ people: 3, score: 8.4 });
    expect((await placesOf('did:skydiving')).map(({ place, people }) => [place.toLowerCase(), people])).toEqual([['monterey', 2], ['oahu', 1]]);
    expect(await getThing('did:skydiving', null)).toMatchObject({ title: 'skydiving', verb: 'went', location: null });
    const [post] = await findPosts(userId, { userId });
    expect(post).toMatchObject({ verb: 'went', title: 'skydiving', others: 2 });
    expect((await searchThings('jumped out of a plane')).map(({ thing }) => thing.key)).toEqual(['did:skydiving']);
  });

  it('take their page from the words, not from whatever key was sent', async () => {
    await logExperience(entry('a pottery class', 'FINE', { verb: 'took', thing: { key: 'did:skydiving', title: 'Rude', detail: '', date: null } }));
    expect((await getDb().thing.findMany()).map((thing) => [thing.key, thing.title])).toEqual([['did:pottery-class', 'a pottery class']]);
    expect((await logExperience(entry('x', 'FINE', { verb: '<b>' }))).error).toBeTruthy();
    expect((await logExperience(entry('🎉🎉', 'FINE'))).error).toBeTruthy();
  });

  it('are only suggested to others once they are known to be stackable', async () => {
    const stackable = async (words: string) => (await searchThings(words)).map(({ thing }) => isStackable(thing));
    await logExperience(entry('went noodling for eels', 'LIKED'));
    expect(await stackable('noodling for eels')).toEqual([false]);
    // The next person's words were checked, and after that it stays that way.
    await as('other-user', () => logExperience(entry('went noodling for eels', 'FINE', { passed: true })));
    await as('third-user', () => logExperience(entry('went noodling for eels', 'FINE')));
    expect(await stackable('noodling for eels')).toEqual([true]);
    await logExperience(entry('skydiving', 'LIKED', { verb: 'went' }));
    expect(await stackable('skydiving')).toEqual([true]);
  });

  it('have a page before anybody did them, if we know them', async () => {
    expect(await getThing('did:karaoke', null)).toMatchObject({ title: 'karaoke', verb: 'sang' });
    expect(await getThing('did:something-unheard-of', null)).toBeNull();
  });
});

describe('want to do', () => {
  const want = (title: string, extra: Partial<WantInput> = {}): WantInput => ({ key: `did:${title}`, title, detail: '', verb: '', category: 'OTHER', location: null, ...extra });
  const names = async (profileId = userId, viewer = userId) => (await wantsOf(profileId, viewer)).map(({ name, location, people, mine }) => [name, location, people, mine]);

  it('keeps a list, once each, that others can see', async () => {
    await as('other-user', () => logExperience(entry('skydiving', 'LIKED', { verb: 'went' })));
    expect(await addWant(want('skydiving', { verb: 'went', location: 'Oahu' }))).toBeNull();
    await addWant(want('skydiving'));
    await addWant(want('built a treehouse'));
    expect(await names()).toEqual([['Build a treehouse', null, 0, true], ['Skydiving', 'Oahu', 1, true]]);
    expect(await names(userId, 'other-user')).toEqual([['Build a treehouse', null, 0, false], ['Skydiving', 'Oahu', 1, null]]);
    // Wanting isn't doing.
    expect((await averageOf('did:skydiving'))?.people).toBe(1);
    expect(await averageOf('did:built-treehouse')).toBeNull();
    await removeWant('did:built-treehouse');
    expect(await names()).toEqual([['Skydiving', 'Oahu', 1, true]]);
  });

  it('crosses off what you did, and only yours', async () => {
    const tour = { key: 'wikipedia:7', title: 'The Eras Tour', category: 'MUSIC' as const, verb: null };
    for (const user of [userId, 'other-user']) await as(user, async () => { await addWant(want('skydiving')); await addWant(want('x', tour)); });
    await logExperience(entry('Skydiving', 'LIKED', { verb: 'went' }));
    expect((await wantsOf(userId, userId)).map(({ key }) => key)).toEqual(['wikipedia:7']);
    // One night of the tour is the tour.
    await logExperience(entry('The Eras Tour', 'LIKED', { thing: { key: 'wikipedia:7:2024-08-15', title: 'The Eras Tour', detail: '', date: '2024-08-15' } }));
    expect(await names()).toEqual([]);
    expect(await wantsOf('other-user', userId)).toHaveLength(2);
  });

  it('shows who else wants to, people you follow first', async () => {
    for (const user of ['third-user', 'other-user']) await as(user, () => addWant(want('skydiving')));
    await addWant(want('skydiving'));
    expect((await wantsOf(userId, userId))[0].others).toBe(2);
    expect((await wantsOf('other-user', userId))[0].others).toBe(1);
    await removeWant('did:skydiving');
    const all = await wantersOf('did:skydiving', 'local-user', ['third-user']);
    expect([all.count, all.people.map(({ id }) => id)]).toEqual([2, ['third-user', 'other-user']]);
    expect((await wantersOf('did:skydiving', 'local-user', [], ['other-user'])).count).toBe(1);
  });

  it('refuses what is over or makes no sense', async () => {
    expect((await addWant(want('x', { key: 'game:nba:1' })))?.error).toBe('That one is over');
    expect((await addWant(want('🎉')))?.error).toBeTruthy();
    expect(await getDb().want.count()).toBe(0);
    expect(await getDb().thing.count()).toBe(0);
  });
});

describe('people nearby', () => {
  it('are found by city, and only if they chose one', async () => {
    await setArea({ name: 'Fremont, California', lat: 37.5483, lng: -121.9886 });
    await as('other-user', () => setArea({ name: 'Oakland, California', lat: 37.8044, lng: -122.2712 }));
    const me = await getDb().profile.findUniqueOrThrow({ where: { id: userId } });
    expect(me).toMatchObject({ areaName: 'Fremont, California', areaLat: 37.5, areaLng: -122 });
    expect((await peopleNear(me))?.sort()).toEqual(['local-user', 'other-user']);
    await as('other-user', () => setArea({ name: 'Los Angeles', lat: 34.05, lng: -118.24 }));
    expect(await peopleNear(me)).toEqual(['local-user']);
    expect(livesNear({ areaLat: null, areaLng: null })).toBeNull();
    await as('other-user', () => setArea(null));
    expect((await setArea({ name: 'Nowhere', lat: 200, lng: 0 })).error).toBeTruthy();
  });
});

describe('feed and people', () => {
  it('lists newest first', async () => {
    await logExperience(entry('Peak', 'LIKED', { ...known('wikipedia:5', 'Peak'), description: 'Windy!' }));
    await as('other-user', () => log(['Nap', 'LIKED']));
    const posts = await findPosts(userId, { userId: { in: ['local-user', 'other-user'] } });
    expect(posts.map((p) => [p.user.username, p.title, p.description])).toEqual([
      ['other', 'Nap', null],
      ['me', 'Peak', 'Windy!'],
    ]);
  });

  it('says who else did it, and whether you did', async () => {
    const peak = known('wikipedia:5', 'Peak');
    await as('other-user', async () => { await logExperience(entry('Peak', 'LIKED', peak)); await logExperience(entry('Peak', 'FINE', peak)); await log(['Nap', 'LIKED']); });
    await as('third-user', () => logExperience(entry('Peak', 'LIKED', peak)));
    const seen = async () => (await findPosts(userId, { userId: 'other-user' })).map((p) => [p.title, p.isMine, p.others, p.youToo]);
    expect(await seen()).toEqual([['Nap', false, 0, false], ['Peak', false, 1, false], ['Peak', false, 1, false]]);
    await logExperience(entry('Peak', 'LIKED', peak));
    expect((await seen())[1]).toEqual(['Peak', false, 2, true]);
    expect((await findPosts(userId, { userId })).map((p) => [p.isMine, p.others, p.youToo])).toEqual([[true, 2, false]]);
  });

  it('finds people by part of their name, but not yourself', async () => {
    expect(await searchPeople('local-user', '@OTH')).toMatchObject([{ username: 'other', isFollowed: false }]);
    expect(await searchPeople('local-user', 'me')).toEqual([]);
  });
});

describe('the reactions migration', () => {
  it('turns old ratings into reactions, in order and scored, without losing anything', async () => {
    const pg = await PGlite.create('memory://');
    const names = (await readdir('prisma/migrations')).filter((name) => /^\d/.test(name)).sort();
    const at = names.findIndex((name) => name.endsWith('reactions_and_things'));
    const run = async (name: string) => pg.exec(await readFile(`prisma/migrations/${name}/migration.sql`, 'utf8'));
    for (const name of names.slice(0, at)) await run(name);
    await pg.exec(`
      INSERT INTO "Profile" ("id", "username", "updatedAt") VALUES ('u', 'u', now());
      INSERT INTO "Experience" ("id", "userId", "title", "experiencedAt", "category", "catalogKey", "rating", "rankOrder") VALUES
        ('1', 'u', 'Film', now(), 'STAGE', 'wikipedia:1', 7, 0),
        ('2', 'u', 'Game', now(), 'SPORTS', NULL, 3, 1),
        ('3', 'u', 'Singer', now(), 'MUSIC', 'wikipedia:3', 8, 2),
        ('4', 'u', 'Unrated', now(), 'OTHER', NULL, NULL, NULL);`);
    await run(names[at]);
    const { rows } = await pg.query('SELECT "title", "reaction", "rankOrder", "score", "rating" FROM "Experience" ORDER BY "rankOrder" NULLS LAST');
    expect(rows).toEqual([
      { title: 'Film', reaction: 'LIKED', rankOrder: 0, score: 9.2, rating: 7 },
      { title: 'Singer', reaction: 'LIKED', rankOrder: 1, score: 7.5, rating: 8 },
      { title: 'Game', reaction: 'DISLIKED', rankOrder: 2, score: 1.7, rating: 3 },
      { title: 'Unrated', reaction: null, rankOrder: null, score: null, rating: null },
    ]);
    expect((await pg.query('SELECT "key", "title" FROM "Thing" ORDER BY "key"')).rows).toEqual([
      { key: 'wikipedia:1', title: 'Film' }, { key: 'wikipedia:3', title: 'Singer' },
    ]);
    await pg.close();
  }, 30_000);
});

describe('the "what did you do" migration', () => {
  it('gives every old entry a page, named the way the app names them', async () => {
    const pg = await PGlite.create('memory://');
    const names = (await readdir('prisma/migrations')).filter((name) => /^\d/.test(name)).sort();
    const at = names.findIndex((name) => name.endsWith('what_did_you_do'));
    const run = async (name: string) => pg.exec(await readFile(`prisma/migrations/${name}/migration.sql`, 'utf8'));
    for (const name of names.slice(0, at)) await run(name);
    const titles = ['it takes two game', "My cousin's wedding", 'The A.M. swim & sauna', '???', 'some glass of the bus'];
    await pg.exec(`INSERT INTO "Profile" ("id", "username", "updatedAt") VALUES ('u', 'u', now())`);
    for (const [i, title] of titles.entries()) {
      await pg.query(`INSERT INTO "Experience" ("id", "userId", "title", "experiencedAt") VALUES ($1, 'u', $2, now())`, [`id${i}`, title]);
    }
    await run(names[at]);
    const { rows } = await pg.query<{ key: string }>('SELECT "catalogKey" AS key FROM "Experience" ORDER BY "id"');
    expect(rows.map((row) => row.key)).toEqual(['did:it-take-two-game', 'did:cousin-wedding', 'did:am-swim-and-sauna', 'did:id3', 'did:glass-of-bus']);
    expect(titles.map(didKey).filter((key) => key !== 'did:')).toEqual(rows.map((row) => row.key).filter((key) => key !== 'did:id3'));
    expect((await pg.query('SELECT "title" FROM "Thing"')).rows).toHaveLength(5);
    await pg.close();
  }, 30_000);
});
