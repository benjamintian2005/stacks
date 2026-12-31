// @vitest-environment node
import { createECDH, randomBytes } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebPushError } from 'web-push';
import { addComment } from '@/lib/actions/comments';
import { logExperience } from '@/lib/actions/experiences';
import { followUser, unfollowUser } from '@/lib/actions/follow';
import { setLike } from '@/lib/actions/likes';
import { forgetPhone, savePhone, tryPhone } from '@/lib/actions/push';
import { blockPerson, report, setSuspended } from '@/lib/actions/safety';
import { getDb, setDb } from '@/lib/db';
import { openLocalDb } from '@/lib/local-db';
import { countNew, notificationsOf, notify } from '@/lib/notifications';
import { isPushEndpoint, pushPublicKey } from '@/lib/push';

// The real actions against a real, in-memory Postgres, like stack.db.test.ts. Only the delivery itself is stubbed.
let userId = 'me';
const { waiting, send, pair } = vi.hoisted(() => ({ waiting: [] as (() => unknown)[], send: vi.fn(), pair: { key: '' } }));
vi.mock('@/lib/auth', () => ({ requireUserId: async () => userId }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => {} }));
vi.mock('next/server', () => ({ after: (run: () => unknown) => void waiting.push(run) }));
vi.mock('web-push', async (original) => ({ ...(await original<typeof import('web-push')>()), sendNotification: send }));
vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

const newKeys = () => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return ecdh;
};
const phoneKeys = { p256dh: newKeys().getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') };
const address = (name: string) => `https://web.push.apple.com/${name}`;

beforeAll(async () => {
  const ecdh = newKeys();
  pair.key = ecdh.getPublicKey('base64url');
  vi.stubEnv('VAPID_PRIVATE_KEY', ecdh.getPrivateKey('base64url'));
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'stacks.example');
  setDb(await openLocalDb('memory://'));
}, 30_000);

beforeEach(async () => {
  userId = 'me';
  await flush();
  send.mockReset().mockResolvedValue({ statusCode: 201 });
  await getDb().profile.deleteMany();
  await getDb().profile.createMany({
    data: ['me', 'sam', 'ana', 'mod'].map((id) => ({ id, username: `${id}_x`, displayName: id === 'sam' ? 'Sam R' : null, isModerator: id === 'mod', activitySeenAt: new Date(Date.now() - 60_000) })),
  });
  for (const id of ['me', 'sam', 'ana', 'mod']) await as(id, () => savePhone({ endpoint: address(id), keys: phoneKeys }));
});

/** What happens after the answer went out. */
async function flush() {
  while (waiting.length > 0) await waiting.shift()!();
}
async function as<T>(user: string, run: () => Promise<T>): Promise<T> {
  userId = user;
  try {
    return await run();
  } finally {
    userId = 'me';
  }
}
const post = async (user: string, title = 'skydiving', description = '') => {
  await as(user, () =>
    logExperience({ title, reaction: 'LIKED', verb: 'went', category: 'OUTDOORS', thing: null, description, location: 'Moab, Utah', experiencedAt: '2026-12-01', photoUrls: [], passed: true }),
  );
  return (await getDb().experience.findFirstOrThrow({ where: { userId: user }, orderBy: { createdAt: 'desc' } })).id;
};
/** Everything sent since the last time: [phone, message]. */
const sent = async () => {
  await flush();
  const calls = send.mock.calls.map(([phone, text]) => [phone.endpoint.split('/').at(-1), JSON.parse(text)] as const);
  send.mockClear();
  return calls;
};

describe('notifications on phones', () => {
  it('say what happened, and lead there', async () => {
    const id = await post('me');
    await as('sam', () => setLike(id, true));
    expect(await sent()).toEqual([['me', { title: 'Sam R liked “Skydiving”', body: '', url: `/experience/${id}`, tag: `liked ${id}`, news: 1 }]]);
    await as('ana', () => addComment({ experienceId: id, text: 'So jealous @sam_x' }));
    const comments = await sent();
    expect(comments.map(([phone, m]) => [phone, m.title, m.body, m.url, m.news]).sort()).toEqual([
      ['me', 'ana_x commented on “Skydiving”', 'So jealous @sam_x', `/experience/${id}#comments`, 2],
      ['sam', 'ana_x mentioned you in “Skydiving”', 'So jealous @sam_x', `/experience/${id}#comments`, 1],
    ]);
    await as('sam', () => followUser('me'));
    expect((await sent()).map(([, m]) => [m.title, m.url])).toEqual([['Sam R followed you', '/u/sam_x']]);
    await post('ana', 'skydiving');
    expect((await sent()).map(([phone, m]) => [phone, m.title])).toEqual([['me', 'ana_x also went skydiving in Moab']]);
  });

  it('are signed by us and thrown away after a day', async () => {
    const id = await post('me');
    await as('sam', () => setLike(id, true));
    await flush();
    const [phone, , options] = send.mock.lastCall!;
    expect(phone).toEqual({ endpoint: address('me'), keys: phoneKeys });
    expect(options).toMatchObject({ TTL: 86400, vapidDetails: { subject: 'https://stacks.example', publicKey: pair.key } });
    expect(pushPublicKey()).toBe(pair.key);
  });

  it("don't repeat a like or follow that is taken back and given again", async () => {
    const id = await post('me');
    for (let i = 0; i < 3; i++) {
      await as('sam', async () => { await setLike(id, true); await followUser('me'); });
      await flush();
      await as('sam', async () => { await setLike(id, false); await unfollowUser('me'); });
    }
    expect((await sent()).length).toBe(2);
    expect([await countNew('me'), (await notificationsOf('me')).length]).toEqual([0, 0]);
    await as('sam', () => setLike(id, true));
    expect((await notificationsOf('me')).map((n) => n.type)).toEqual(['LIKED']);
    expect(await getDb().notification.count({ where: { userId: 'me' } })).toBe(2);
  });

  it("aren't sent for something that was taken back, blocked or never saved", async () => {
    const id = await post('me');
    await as('sam', async () => { await setLike(id, true); await setLike(id, false); });
    expect(await sent()).toEqual([]);
    await as('ana', () => addComment({ experienceId: id, text: 'hi' }));
    await blockPerson('ana');
    expect(await sent()).toEqual([]);
    await expect(
      getDb().$transaction(async (tx) => {
        await notify(tx, { type: 'FOLLOWED', actorId: 'sam' }, ['me']);
        throw new Error('oops');
      }),
    ).rejects.toThrow('oops');
    expect(await sent()).toEqual([]);
  });

  it('go to every phone somebody has, and never to a suspended person', async () => {
    await savePhone({ endpoint: address('tablet'), keys: phoneKeys });
    await as('sam', () => followUser('me'));
    expect((await sent()).map(([phone]) => phone).sort()).toEqual(['me', 'tablet']);
    await as('mod', () => setSuspended('me', true));
    await getDb().$transaction((tx) => notify(tx, { type: 'FOLLOWED', actorId: 'ana' }, ['me']));
    expect(await sent()).toEqual([]);
  });

  it('forget phones that are gone, but not when the service has a bad day', async () => {
    const fail = (status: number) => send.mockRejectedValueOnce(new WebPushError('no', status, {}, '', address('me')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fail(500);
    await as('sam', () => followUser('me'));
    await flush();
    expect(await getDb().pushSubscription.count({ where: { userId: 'me' } })).toBe(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('push.apple.com');
    fail(410);
    await as('ana', () => followUser('me'));
    await flush();
    expect(await getDb().pushSubscription.count({ where: { userId: 'me' } })).toBe(0);
    warn.mockRestore();
  });

  it('keep long words within what a message can hold', async () => {
    const id = await post('me', 'x'.repeat(200));
    await as('sam', () => addComment({ experienceId: id, text: '🎉'.repeat(1000) }));
    await flush();
    expect(Buffer.byteLength(send.mock.lastCall![1])).toBeLessThan(3000);
  });

  it('tell moderators about the first report on something, not every one', async () => {
    const id = await post('sam');
    await flush();
    send.mockClear();
    await report({ kind: 'POST', targetId: id, reason: 'SPAM', note: 'secret' });
    await as('ana', () => report({ kind: 'POST', targetId: id, reason: 'OTHER', note: '' }));
    expect(await sent()).toEqual([['mod', { title: 'New report', body: 'Spam or fake, about a post', url: '/reports', tag: 'reports', news: 1 }]]);
    await as('mod', () => report({ kind: 'PERSON', targetId: 'ana', reason: 'SPAM', note: '' }));
    expect(await sent()).toEqual([]);
  });
});

describe('phones', () => {
  it('belong to whoever used them last', async () => {
    await as('sam', () => savePhone({ endpoint: address('me'), keys: phoneKeys }));
    await as('ana', () => followUser('me'));
    expect(await sent()).toEqual([]);
    await forgetPhone(address('me'));
    expect(await getDb().pushSubscription.count({ where: { userId: 'sam' } })).toBe(2);
    await as('sam', () => forgetPhone(address('me')));
    expect(await getDb().pushSubscription.count({ where: { userId: 'sam' } })).toBe(1);
  });

  it('can be tried, one at a time and only your own', async () => {
    await savePhone({ endpoint: address('tablet'), keys: phoneKeys });
    expect(await tryPhone(address('tablet'))).toBe(true);
    expect((await sent()).map(([phone, m]) => [phone, m.title])).toEqual([['tablet', 'It works']]);
    expect(await tryPhone(address('sam'))).toBe(false);
    expect(await sent()).toEqual([]);
  });

  it('are ten at most, the newest', async () => {
    for (let i = 0; i < 12; i++) await savePhone({ endpoint: address(`n${i}`), keys: phoneKeys });
    const left = (await getDb().pushSubscription.findMany({ where: { userId: 'me' } })).map((phone) => phone.endpoint);
    expect(left.length).toBe(10);
    expect(left).toContain(address('n11'));
    expect(left).not.toContain(address('me'));
  });

  it('have to be at a real push service', async () => {
    for (const good of [address('x'), 'https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://wns2-by3p.notify.windows.com/w/?token=x']) expect(isPushEndpoint(good)).toBe(true);
    for (const bad of ['http://web.push.apple.com/x', 'https://push.apple.com.evil.com/x', 'https://evil.com/fcm.googleapis.com', 'https://evilpush.apple.com.', 'https://web.push.apple.com:8080/x', 'https://localhost/x', 'https://169.254.169.254/', 'https://a@web.push.apple.com/x', 'x'])
      expect(isPushEndpoint(bad)).toBe(false);
    expect(await savePhone({ endpoint: 'https://evil.com/x', keys: phoneKeys })).toBe(false);
    expect(await savePhone({ endpoint: address('y'), keys: { p256dh: 'short', auth: phoneKeys.auth } })).toBe(false);
  });
});
