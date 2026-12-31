'use server';

import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { countNew } from '@/lib/notifications';
import { isPushEndpoint, sendTo } from '@/lib/push';

const phoneSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  // A point on a curve and 16 random bytes, always this long.
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{86,88}=?$/), auth: z.string().regex(/^[\w-]{22}={0,2}$/) }),
});

const MOST_PHONES = 10;

/** From now on this phone gets what is for you, and nobody else's. */
export async function savePhone(input: z.infer<typeof phoneSchema>): Promise<boolean> {
  const userId = await requireUserId();
  const parsed = phoneSchema.safeParse(input);
  if (!parsed.success) return false;
  const { endpoint, keys } = parsed.data;
  await getDb().pushSubscription.upsert({ where: { endpoint }, create: { endpoint, userId, ...keys }, update: { userId, ...keys } });
  const old = await getDb().pushSubscription.findMany({ where: { userId, endpoint: { not: endpoint } }, orderBy: { createdAt: 'desc' }, skip: MOST_PHONES - 1, select: { endpoint: true } });
  if (old.length > 0) await getDb().pushSubscription.deleteMany({ where: { endpoint: { in: old.map((phone) => phone.endpoint) } } });
  return true;
}

export async function forgetPhone(endpoint: string): Promise<void> {
  const userId = await requireUserId();
  await getDb().pushSubscription.deleteMany({ where: { endpoint: String(endpoint), userId } });
}

/** Shows one right now, on this phone only. */
export async function tryPhone(endpoint: string): Promise<boolean> {
  const userId = await requireUserId();
  const message = { title: 'It works', body: 'This is how Stacks tells you about likes, comments and followers.', url: '/activity', tag: 'test', news: await countNew(userId) };
  return (await sendTo(userId, message, String(endpoint))) > 0;
}
