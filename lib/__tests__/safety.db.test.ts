// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addComment } from '@/lib/actions/comments';
import { deleteExperience, editExperience, logExperience, type LogExperienceInput } from '@/lib/actions/experiences';
import { followUser } from '@/lib/actions/follow';
import { setLike } from '@/lib/actions/likes';
import { updateProfile } from '@/lib/actions/profile';
import { blockPerson, deleteReported, ignoreReports, report, setSuspended, unblockPerson } from '@/lib/actions/safety';
import { addWant } from '@/lib/actions/wants';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { countNew, notificationsOf } from '@/lib/notifications';
import { findProfile, followersOf, followingOf, likersOf } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { blockedBy, countCases, openCases, suspendedPeople, visibleTo } from '@/lib/safety';
import { popularThings, searchPeople } from '@/lib/search';
import { averageOf, averages, placesOf, recordOf, searchThings } from '@/lib/things';
import { wantersOf } from '@/lib/wants';

// The real actions against a real, in-memory Postgres, like stack.db.test.ts.
let userId = 'me';
const deleted = vi.fn();
const redirected = vi.fn();
vi.mock('@/lib/auth', () => ({ requireUserId: async () => userId, accountPicture: async () => null }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => redirected(to) }));
vi.mock('next/server', () => ({ after: (run: () => unknown) => run() }));
vi.mock('@vercel/blob', () => ({ del: async (urls: string[]) => deleted(urls) }));
vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

beforeAll(async () => {
  setDb(await openLocalDb('memory://'));
}, 30_000);

beforeEach(async () => {
  userId = 'me';
  deleted.mockClear();
  redirected.mockClear();
  await getDb().profile.deleteMany();
  await getDb().thing.deleteMany();
  await getDb().profile.createMany({ data: ['me', 'sam', 'ana', 'mod'].map((id) => ({ id, username: `${id}_x`, isModerator: id === 'mod' })) });
});

const as = async <T>(user: string, run: () => Promise<T>): Promise<T> => {
  userId = user;
  try {
    return await run();
  } finally {
    userId = 'me';
  }
};
const post = async (user: string, title = 'skydiving', extra: Partial<LogExperienceInput> = {}) => {
  await as(user, () =>
    logExperience({ title, reaction: 'LIKED', verb: 'went', category: 'OUTDOORS', thing: null, description: '', location: 'Moab, Utah', experiencedAt: '2026-12-01', photoUrls: [], passed: true, ...extra }),
  );
  return (await getDb().experience.findFirstOrThrow({ where: { userId: user }, orderBy: { createdAt: 'desc' } })).id;
};
const comment = async (user: string, experienceId: string, text: string) => {
  const failed = await as(user, () => addComment({ experienceId, text }));
  return failed ?? (await getDb().comment.findFirstOrThrow({ where: { userId: user, experienceId }, orderBy: { createdAt: 'desc' } })).id;
};
const blob = (name: string) => `https://abc.public.blob.vercel-storage.com/${name}`;

/** Every place where `viewer` could come across `other`. */
async function sightings(viewer: string, other: string, anasPost: string): Promise<string[]> {
  const ids = (people: { id: string }[]) => people.some(({ id }) => id === other);
  const [shared] = await findPosts(viewer, { id: anasPost });
  const comments = await getDb().comment.findMany({ where: { experienceId: anasPost, user: visibleTo(viewer) }, select: { userId: true } });
  const places: Record<string, boolean> = {
    feed: (await findPosts(viewer, {})).some((p) => p.user.id === other),
    'their posts': (await findPosts(viewer, { userId: other })).length > 0,
    search: ids(await searchPeople(viewer, `${other}_x`)),
    'new people': ids(await searchPeople(viewer, '')),
    followers: ids(await followersOf('ana', viewer)),
    following: ids(await followingOf('ana', viewer)),
    likers: ids(await likersOf(anasPost, viewer)),
    'like count': shared._count.likes === 2,
    'comment count': shared._count.comments === 2,
    comments: comments.some((c) => c.userId === other),
    wanters: ids((await wantersOf('did:pottery', viewer, [])).people),
    activity: (await notificationsOf(viewer)).some((n) => n.actor.id === other),
  };
  return Object.keys(places).filter((place) => places[place]);
}

describe('blocking', () => {
  /** Me and Sam both everywhere: around Ana, around each other. */
  async function mingle() {
    const anas = await post('ana', 'karaoke');
    const mine = await post('me');
    const sams = await post('sam');
    for (const user of ['me', 'sam']) {
      await as(user, () => followUser('ana'));
      await as('ana', () => followUser(user));
      await as(user, () => setLike(anas, true));
      await comment(user, anas, `by ${user}`);
      await as(user, () => addWant({ key: 'did:pottery', title: 'pottery', detail: '', verb: 'did', category: 'OTHER', location: null }));
    }
    await followUser('sam');
    await as('sam', () => followUser('me'));
    await setLike(sams, true);
    await as('sam', () => setLike(mine, true));
    await comment('sam', mine, 'nice');
    await comment('me', sams, 'you too');
    return { anas, mine, sams };
  }

  it('hides the two from each other everywhere, both ways, and nobody from anyone else', async () => {
    const { anas, mine, sams } = await mingle();
    const everywhere = ['feed', 'their posts', 'search', 'new people', 'followers', 'following', 'likers', 'like count', 'comment count', 'comments', 'wanters', 'activity'];
    expect(await sightings('me', 'sam', anas)).toEqual(everywhere);
    expect(await sightings('sam', 'me', anas)).toEqual(everywhere);

    expect(await blockPerson('sam')).toBeNull();
    expect(await sightings('me', 'sam', anas)).toEqual([]);
    expect(await sightings('sam', 'me', anas)).toEqual([]);
    expect(await sightings('ana', 'sam', anas)).toEqual(everywhere);

    // Sam can't tell, I can undo it.
    expect(await findProfile('me_x', 'sam')).toBeNull();
    expect(await findProfile('sam_x', 'me')).toMatchObject({ id: 'sam', isBlocked: true });
    expect((await findProfile('sam_x', 'ana'))?.isBlocked).toBe(false);
    expect((await blockedBy('me')).map((p) => p.id)).toEqual(['sam']);
    expect(await blockedBy('sam')).toEqual([]);

    // What Sam left under my post is gone for everybody. What I left under Sam's isn't mine to tidy.
    expect((await findPosts('ana', { id: mine }))[0]._count).toEqual({ likes: 0, comments: 0 });
    expect((await findPosts('ana', { id: sams }))[0]._count).toEqual({ likes: 1, comments: 1 });
    // Totals don't say who, so they stay.
    expect((await averageOf('did:skydiving'))?.people).toBe(2);
  });

  it('stops them from reaching each other, even if they know the post', async () => {
    const { mine, sams } = await mingle();
    await blockPerson('sam');
    await getDb().notification.deleteMany();
    for (const [user, other, their] of [['me', 'sam', sams], ['sam', 'me', mine]]) {
      await as(user, async () => {
        await setLike(their, false);
        await setLike(their, true);
        await followUser(other);
        expect(await addComment({ experienceId: their, text: 'hello?' })).toEqual({ error: 'That post was deleted' });
      });
      expect(await getDb().like.count({ where: { userId: user, experienceId: their } })).toBe(0);
      expect(await getDb().follow.count({ where: { followerId: user, followingId: other } })).toBe(0);
    }
    // Mentions and doing the same thing don't get through either.
    await post('sam', 'pottery', { description: 'thanks @me_x and @ana_x' });
    await post('me', 'pottery');
    await editExperience(mine, { description: '@sam_x', location: '', experiencedAt: '2026-12-01' });
    expect((await getDb().notification.findMany()).map((n) => `${n.actorId} ${n.type} ${n.userId}`)).toEqual(['sam MENTIONED ana']);
  });

  it("hides news about a third person's comment on a post you can't open", async () => {
    const sams = await post('sam');
    await comment('ana', sams, 'look @me_x');
    expect(await countNew('me')).toBe(1);
    await blockPerson('sam');
    expect([await countNew('me'), (await notificationsOf('me')).length]).toEqual([0, 0]);
  });

  it('can be undone, by whoever did it', async () => {
    await blockPerson('sam');
    await blockPerson('sam');
    await as('sam', () => unblockPerson('me'));
    expect(await findProfile('me_x', 'sam')).toBeNull();
    await unblockPerson('sam');
    expect(await findProfile('me_x', 'sam')).toMatchObject({ isBlocked: false });
    await as('sam', () => followUser('me'));
    expect((await followersOf('me', 'me')).map((p) => p.id)).toEqual(['sam']);
  });

  it('works both ways at once, and not on yourself or nobody', async () => {
    await blockPerson('sam', true);
    expect(redirected.mock.lastCall).toEqual(['/u/sam_x']);
    await as('sam', () => blockPerson('me'));
    await unblockPerson('sam');
    expect(await findProfile('sam_x', 'me')).toBeNull();
    expect((await blockPerson('me'))?.error).toBeTruthy();
    expect((await blockPerson('gone'))?.error).toBeTruthy();
  });
});

describe('reporting', () => {
  it('collects what people say about the same thing, once each', async () => {
    const id = await post('sam', 'skydiving', { description: 'Buy my coins', photoUrls: [blob('a.jpg')] });
    const about = { kind: 'POST', targetId: id } as const;
    expect(await report({ ...about, reason: 'SPAM', note: '' })).toBeNull();
    // Changed after the first report, which keeps what it said.
    await as('sam', () => editExperience(id, { description: 'Lovely day', location: '', experiencedAt: '2026-12-01' }));
    await as('ana', () => report({ ...about, reason: 'OTHER', note: ' Not a real jump ' }));
    await as('ana', () => report({ ...about, reason: 'HARMFUL', note: 'Changed my mind' }));
    const [only, ...rest] = await openCases();
    expect(rest).toEqual([]);
    expect(only).toMatchObject({ ...about, person: { id: 'sam' }, photos: [blob('a.jpg')], isGone: false });
    expect(only.quote).toBe('Skydiving\nMoab, Utah\nBuy my coins');
    expect(only.reports.map((r) => [r.reporter.username, r.reason, r.note])).toEqual([['ana_x', 'HARMFUL', 'Changed my mind'], ['me_x', 'SPAM', null]]);
    // Deleting it doesn't make the report go away.
    await as('sam', () => deleteExperience(id));
    expect((await openCases())[0]).toMatchObject({ isGone: true, quote: only.quote });
  });

  it('covers comments and people, and refuses nonsense', async () => {
    const mine = await post('me');
    const rude = (await comment('sam', mine, 'You are awful')) as string;
    await report({ kind: 'COMMENT', targetId: rude, reason: 'HARASSMENT', note: '' });
    await as('sam', () => updateProfile({ displayName: 'Taylor Swift', bio: 'The real one', website: '' }));
    await report({ kind: 'PERSON', targetId: 'sam', reason: 'IMPERSONATION', note: '' });
    expect((await openCases()).map((c) => [c.kind, c.quote])).toEqual([['PERSON', 'Taylor Swift\nThe real one'], ['COMMENT', 'You are awful']]);
    expect((await report({ kind: 'POST', targetId: mine, reason: 'SPAM', note: '' }))?.error).toBe('That one is yours');
    expect((await report({ kind: 'POST', targetId: 'gone', reason: 'SPAM', note: '' }))?.error).toBe('That is gone already');
    expect((await report({ kind: 'PERSON', targetId: 'sam', reason: 'NOPE' as 'SPAM', note: '' }))?.error).toBe('Pick a reason');
    await getDb().report.createMany({ data: Array.from({ length: 50 }, (_, i) => ({ reporterId: 'ana', personId: 'sam', kind: 'POST' as const, targetId: `p${i}`, reason: 'SPAM' as const, quote: 'x' })) });
    expect((await as('ana', () => report({ kind: 'PERSON', targetId: 'sam', reason: 'SPAM', note: '' })))?.error).toContain('a lot');
  });

  it('shows up as news for moderators only', async () => {
    const id = await post('sam');
    await report({ kind: 'POST', targetId: id, reason: 'SPAM', note: '' });
    await as('ana', () => report({ kind: 'POST', targetId: id, reason: 'SPAM', note: '' }));
    expect([await countCases(), await countNew('mod'), await countNew('ana'), await countNew('sam')]).toEqual([1, 1, 0, 0]);
    await getDb().profile.update({ where: { id: 'mod' }, data: { activitySeenAt: new Date() } });
    expect([await countCases(), await countNew('mod')]).toEqual([1, 0]);
  });
});

describe('moderating', () => {
  it('is for moderators only', async () => {
    const id = await post('sam');
    const target = { kind: 'POST', targetId: id } as const;
    for (const attempt of [() => deleteReported(target), () => ignoreReports(target), () => setSuspended('sam', true)]) await expect(attempt()).rejects.toThrow('Only for moderators');
    expect((await findPosts('me', { id })).length).toBe(1);
  });

  it('deletes a post with its photos and page, and closes the gap in the ranking', async () => {
    await post('ana', 'karaoke', { photoUrls: [blob('shared.jpg')] });
    const first = await post('sam', 'karaoke');
    const bad = await post('sam', 'a nasty made up thing', { photoUrls: [blob('bad.jpg'), blob('shared.jpg'), blob('people/ana/picture.jpg')] });
    await post('sam', 'pottery');
    expect((await searchThings('nasty made up thing')).length).toBe(1);
    await report({ kind: 'POST', targetId: bad, reason: 'HARMFUL', note: '' });
    await as('mod', () => deleteReported({ kind: 'POST', targetId: bad }));
    expect(await openCases()).toEqual([]);
    expect((await getDb().experience.findMany({ where: { userId: 'sam' }, orderBy: { rankOrder: 'asc' } })).map((e) => e.rankOrder)).toEqual([0, 1]);
    // Not photos that others use, or somebody's profile picture.
    expect(deleted.mock.calls).toEqual([[[blob('bad.jpg')]]]);
    expect(await searchThings('nasty made up thing')).toEqual([]);
    await as('mod', () => deleteReported({ kind: 'POST', targetId: first }));
    expect((await searchThings('karaoke')).length).toBe(1);
  });

  it('deletes a comment, or lets it be until it is reported again', async () => {
    const mine = await post('me');
    const [one, two] = [(await comment('sam', mine, 'one')) as string, (await comment('sam', mine, 'two')) as string];
    for (const targetId of [one, two]) await report({ kind: 'COMMENT', targetId, reason: 'SPAM', note: '' });
    await as('mod', () => ignoreReports({ kind: 'COMMENT', targetId: one }));
    await as('mod', () => deleteReported({ kind: 'COMMENT', targetId: two }));
    expect((await getDb().comment.findMany()).map((c) => c.text)).toEqual(['one']);
    expect(await openCases()).toEqual([]);
    await report({ kind: 'COMMENT', targetId: one, reason: 'HARASSMENT', note: '' });
    expect((await openCases()).length).toBe(1);
  });

  it('suspends people: gone everywhere and out of the totals, and back as they were', async () => {
    const anas = await post('ana', 'skydiving');
    const sams = await post('sam', 'skydiving');
    await comment('sam', anas, 'hi');
    await as('sam', () => followUser('ana'));
    await report({ kind: 'POST', targetId: sams, reason: 'SPAM', note: '' });
    await report({ kind: 'PERSON', targetId: 'sam', reason: 'SPAM', note: '' });
    const totals = async () => [
      (await averageOf('did:skydiving'))?.people, (await averages(['did:skydiving'])).get('did:skydiving')?.people,
      (await recordOf('did:skydiving')).reactions.LIKED, (await placesOf('did:skydiving'))[0].people,
    ];
    expect(await totals()).toEqual([2, 2, 2, 2]);

    await as('mod', () => setSuspended('sam', true));
    expect(await openCases()).toEqual([]);
    expect(await sightings('me', 'sam', anas)).toEqual([]);
    expect(await sightings('mod', 'sam', anas)).toEqual([]);
    expect(await findProfile('sam_x', 'me')).toBeNull();
    expect(await totals()).toEqual([1, 1, 1, 1]);
    expect((await popularThings()).map((thing) => thing.key)).toEqual(['did:skydiving']);
    expect((await suspendedPeople()).map((p) => p.id)).toEqual(['sam']);

    await as('mod', () => setSuspended('sam', false));
    expect(await totals()).toEqual([2, 2, 2, 2]);
    expect((await followersOf('ana', 'me')).map((p) => p.id)).toEqual(['sam']);
  });

  it("can't suspend a moderator", async () => {
    await report({ kind: 'PERSON', targetId: 'mod', reason: 'OTHER', note: '' });
    await as('mod', () => setSuspended('mod', true));
    expect(await suspendedPeople()).toEqual([]);
    expect((await openCases()).length).toBe(1);
  });
});
