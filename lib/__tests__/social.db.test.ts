// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { markActivitySeen } from '@/lib/actions/activity';
import { addComment, deleteComment } from '@/lib/actions/comments';
import { deleteExperience, editExperience, logExperience, type LogExperienceInput } from '@/lib/actions/experiences';
import { followUser, unfollowUser } from '@/lib/actions/follow';
import { setLike } from '@/lib/actions/likes';
import { createProfile, setPicture, updateProfile } from '@/lib/actions/profile';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { countNew, notificationsOf } from '@/lib/notifications';
import { findProfile, followersOf, followingOf, likersOf } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { searchPeople } from '@/lib/search';

// The real actions against a real, in-memory Postgres, like stack.db.test.ts.
let userId = 'me';
const deleted = vi.fn(async () => {});
vi.mock('@/lib/auth', () => ({ requireUserId: async () => userId, accountPicture: async () => 'https://img.clerk.com/x' }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => {} }));
vi.mock('next/server', () => ({ after: (run: () => unknown) => run() }));
vi.mock('@vercel/blob', () => ({ del: (url: string) => (deleted as (url: string) => Promise<void>)(url) }));
vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

beforeAll(async () => {
  setDb(await openLocalDb('memory://'));
}, 30_000);

beforeEach(async () => {
  userId = 'me';
  deleted.mockClear();
  await getDb().profile.deleteMany();
  await getDb().profile.createMany({ data: ['me', 'sam', 'ana'].map((id) => ({ id, username: `${id}_x`, displayName: id.toUpperCase() })) });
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
    logExperience({ title, reaction: 'LIKED', verb: 'went', category: 'OUTDOORS', thing: null, description: '', location: '', experiencedAt: '2026-12-01', photoUrls: [], passed: true, ...extra }),
  );
  return (await getDb().experience.findFirstOrThrow({ where: { userId: user }, orderBy: { createdAt: 'desc' } })).id;
};
const news = async (user: string) => (await notificationsOf(user)).map((n) => `${n.actor.id} ${n.type}`);

describe('activity', () => {
  it('tells you about likes, once, and takes it back with the like', async () => {
    const id = await post('me');
    await as('sam', () => setLike(id, true));
    await as('sam', () => setLike(id, true));
    await setLike(id, true);
    expect(await news('me')).toEqual(['sam LIKED']);
    expect((await likersOf(id, 'me')).map((p) => p.id).sort()).toEqual(['me', 'sam']);
    await as('sam', () => setLike(id, false));
    expect(await news('me')).toEqual([]);
    await setLike('gone', true);
  });

  it('tells the author about comments, and others when they are mentioned', async () => {
    const id = await post('me');
    expect(await as('sam', () => addComment({ experienceId: id, text: 'Same! @ANA_X @me_x @sam_x @nobody' }))).toBeNull();
    expect(await news('me')).toEqual(['sam COMMENTED']);
    expect(await news('ana')).toEqual(['sam MENTIONED']);
    expect(await news('sam')).toEqual([]);
    expect((await addComment({ experienceId: id, text: '  ' }))?.error).toBeTruthy();
    expect((await addComment({ experienceId: 'gone', text: 'hi' }))?.error).toBe('That post was deleted');
    expect((await addComment({ experienceId: id, text: 'x'.repeat(2001) }))?.error).toBeTruthy();
  });

  it('lets you delete your comments and those on your posts, and their news goes too', async () => {
    const id = await post('me');
    for (const user of ['sam', 'ana', 'sam']) await as(user, () => addComment({ experienceId: id, text: `by ${user}` }));
    const [first, second, third] = (await getDb().comment.findMany({ orderBy: { createdAt: 'asc' } })).map((c) => c.id);
    await as('ana', () => deleteComment(first));
    expect(await getDb().comment.count()).toBe(3);
    await as('ana', () => deleteComment(second));
    await deleteComment(third);
    expect((await getDb().comment.findMany()).map((c) => c.id)).toEqual([first]);
    expect(await news('me')).toEqual(['sam COMMENTED']);
  });

  it('tells you about new followers, and lists them', async () => {
    await as('sam', () => followUser('me'));
    await as('sam', () => followUser('me'));
    await as('sam', () => followUser('sam'));
    await as('ana', () => followUser('me'));
    await followUser('sam');
    expect(await news('me')).toEqual(['ana FOLLOWED', 'sam FOLLOWED']);
    expect((await followersOf('me', 'me')).map((p) => [p.id, p.isFollowed, p.followsYou])).toEqual([['ana', false, true], ['sam', true, true]]);
    expect((await followingOf('me', 'ana')).map((p) => [p.id, p.isFollowed])).toEqual([['sam', false]]);
    await as('sam', () => unfollowUser('me'));
    expect(await news('me')).toEqual(['ana FOLLOWED']);
  });

  it('tells you when somebody did what you did, but not when they go again', async () => {
    await post('me');
    await post('ana', 'pottery');
    await post('sam', 'skydiving', { description: 'Thanks @ana_x', location: 'Moab, Utah' });
    await post('sam');
    expect(await news('me')).toEqual(['sam DID_TOO']);
    expect(await news('ana')).toEqual(['sam MENTIONED']);
    // Mentioned already, so not twice.
    await post('ana', 'skydiving', { description: 'with @me_x' });
    expect(await news('me')).toEqual(['ana MENTIONED', 'sam DID_TOO']);
  });

  it('only bothers followers once many people did it', async () => {
    const crowd = Array.from({ length: 21 }, (_, i) => `p${i}`);
    await getDb().profile.createMany({ data: crowd.map((id) => ({ id, username: `${id}_x` })) });
    await getDb().experience.createMany({ data: crowd.map((id) => ({ userId: id, title: 'karaoke', catalogKey: 'did:karaoke', experiencedAt: new Date() })) });
    await as('p3', () => followUser('me'));
    await post('me', 'karaoke');
    expect((await getDb().notification.findMany({ where: { type: 'DID_TOO' } })).map((n) => n.userId)).toEqual(['p3']);
  });

  it('counts what is new until you look', async () => {
    const id = await post('me');
    await getDb().profile.update({ where: { id: 'me' }, data: { activitySeenAt: new Date(Date.now() - 60_000) } });
    await as('sam', () => setLike(id, true));
    await as('ana', () => setLike(id, true));
    expect(await countNew('me')).toBe(2);
    await markActivitySeen();
    expect(await countNew('me')).toBe(0);
    await deleteExperience(id);
    expect(await news('me')).toEqual([]);
  });
});

describe('editing a post', () => {
  it('changes the note, place and day, and only tells people who are new in it', async () => {
    const id = await post('me', 'skydiving', { description: 'with @sam_x' });
    await editExperience(id, { description: 'with @sam_x and @ana_x', location: 'Oahu', experiencedAt: '2026-11-30' });
    expect(await news('sam')).toEqual(['me MENTIONED']);
    expect(await news('ana')).toEqual(['me MENTIONED']);
    const [shown] = await findPosts('me', { id });
    expect(shown).toMatchObject({ description: 'with @sam_x and @ana_x', location: 'Oahu', title: 'skydiving' });
    expect(shown.mentions.sort()).toEqual(['ana_x', 'sam_x']);
    expect((await as('sam', () => editExperience(id, { description: 'mine now', location: '', experiencedAt: '2026-11-30' })))?.error).toBeTruthy();
    expect((await editExperience(id, { description: '', location: '', experiencedAt: 'soon' }))?.error).toBeTruthy();
    expect((await findPosts('me', { id }))[0].description).toBe('with @sam_x and @ana_x');
  });

  it('refuses photos from somewhere else', async () => {
    const result = await logExperience({ title: 'x1', reaction: 'LIKED', verb: '', category: 'OTHER', thing: null, description: '', location: '', experiencedAt: '2026-12-01', passed: false, photoUrls: ['https://evil.com/x.jpg'] });
    expect(result.error).toContain('photos');
  });
});

describe('profiles', () => {
  const mine = 'https://abc.public.blob.vercel-storage.com/people/me/picture-1.jpg';

  it('keep a name, bio and link', async () => {
    expect(await updateProfile({ displayName: ' Ben ', bio: 'Hi @sam_x', website: 'example.com' })).toEqual({});
    expect(await findProfile('ME_X', 'me')).toMatchObject({ displayName: 'Ben', bio: 'Hi @sam_x', website: 'https://example.com/' });
    expect((await updateProfile({ displayName: '', bio: '', website: 'javascript:alert(1)' })).error).toBeTruthy();
    expect(await updateProfile({ displayName: '', bio: '', website: '' })).toEqual({});
    expect(await findProfile('me_x', 'me')).toMatchObject({ displayName: null, bio: null, website: null });
  });

  it('take only your own pictures, and clean up the old one', async () => {
    expect(await setPicture({ which: 'avatarUrl', url: mine })).toEqual({});
    expect(deleted).not.toHaveBeenCalled();
    expect((await setPicture({ which: 'avatarUrl', url: mine.replace('/me/', '/sam/') })).error).toBeTruthy();
    expect((await as('sam', () => setPicture({ which: 'bannerUrl', url: mine }))).error).toBeTruthy();
    expect(await setPicture({ which: 'avatarUrl', url: null })).toEqual({});
    expect(deleted.mock.calls).toEqual([[mine]]);
    // The one from signing in isn't ours to delete.
    await getDb().profile.update({ where: { id: 'me' }, data: { avatarUrl: 'https://img.clerk.com/x' } });
    await setPicture({ which: 'avatarUrl', url: mine });
    expect(deleted).toHaveBeenCalledTimes(1);
  });

  it('start with the picture you signed in with, if you want, and a name nobody else has', async () => {
    expect((await as('new', () => createProfile({ username: 'SAM_X', picture: null }))).error).toBe('That username is already taken');
    await expect(getDb().profile.create({ data: { id: 'new', username: 'SAM_X' } })).rejects.toThrow();
    await as('new', () => createProfile({ username: 'Newbie', picture: 'account' }));
    expect(await findProfile('newbie', 'me')).toMatchObject({ username: 'Newbie', avatarUrl: 'https://img.clerk.com/x' });
    await as('new2', () => createProfile({ username: 'newer', picture: mine }));
    expect((await findProfile('newer', 'me'))?.avatarUrl).toBeNull();
  });

  it("aren't mixed up with ones that look alike", async () => {
    // To a database, "_" can mean "any letter".
    await getDb().profile.deleteMany({ where: { id: 'sam' } });
    await getDb().profile.create({ data: { id: 'other', username: 'samax' } });
    expect(await findProfile('sam_x', 'me')).toBeNull();
    expect(await findProfile('%', 'me')).toBeNull();
    expect((await findProfile('SAMAX', 'me'))?.id).toBe('other');
    const id = await post('me', 'skydiving', { description: 'with @sam_x' });
    expect(await news('other')).toEqual([]);
    expect((await findPosts('me', { id }))[0].mentions).toEqual([]);
    await as('new', () => createProfile({ username: 'sam_x', picture: null }));
    expect((await findProfile('Sam_X', 'me'))?.id).toBe('new');
  });

  it('are found with the people you follow first', async () => {
    await getDb().profile.update({ where: { id: 'ana' }, data: { createdAt: new Date('2020-01-01') } });
    expect((await searchPeople('me', '_x')).map((p) => p.id)).toEqual(['sam', 'ana']);
    await followUser('ana');
    expect((await searchPeople('me', '_x')).map((p) => p.id)).toEqual(['ana', 'sam']);
  });
});
