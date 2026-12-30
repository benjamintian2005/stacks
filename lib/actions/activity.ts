'use server';

import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';

/** Everything up to now has been seen. Doesn't refresh the page: what was new should stay marked while you look at it. */
export async function markActivitySeen(): Promise<void> {
  const userId = await requireUserId();
  await getDb().profile.updateMany({ where: { id: userId }, data: { activitySeenAt: new Date() } });
}
