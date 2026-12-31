'use server';

import { revalidatePath } from 'next/cache';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { notifyOnce, undo } from '@/lib/notifications';
import { visibleAmong } from '@/lib/safety';

export async function followUser(targetUserId: string): Promise<void> {
  const userId = await requireUserId();
  if (userId === targetUserId) return;

  await getDb().$transaction(async (tx) => {
    if ((await visibleAmong(tx, userId, [targetUserId])).length === 0) return;
    const { count } = await tx.follow.createMany({ data: [{ followerId: userId, followingId: targetUserId }], skipDuplicates: true });
    if (count > 0) await notifyOnce(tx, { type: 'FOLLOWED', actorId: userId, userId: targetUserId }, targetUserId);
  });
  revalidatePath('/', 'layout');
}

export async function unfollowUser(targetUserId: string): Promise<void> {
  const userId = await requireUserId();
  await getDb().$transaction(async (tx) => {
    await tx.follow.deleteMany({ where: { followerId: userId, followingId: targetUserId } });
    await undo(tx, { type: 'FOLLOWED', actorId: userId, userId: targetUserId });
  });
  revalidatePath('/', 'layout');
}
