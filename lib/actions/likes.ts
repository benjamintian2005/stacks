'use server';

import { revalidatePath } from 'next/cache';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { notify } from '@/lib/notifications';
import { visibleTo } from '@/lib/safety';

/** Says what it should become instead of flipping it, so a double tap can't end up the wrong way round. */
export async function setLike(experienceId: string, liked: boolean): Promise<void> {
  const userId = await requireUserId();
  await getDb().$transaction(async (tx) => {
    if (liked) {
      const experience = await tx.experience.findFirst({ where: { id: experienceId, user: visibleTo(userId) }, select: { userId: true } });
      if (!experience) return;
      const { count } = await tx.like.createMany({ data: [{ userId, experienceId }], skipDuplicates: true });
      if (count > 0) await notify(tx, { type: 'LIKED', actorId: userId, experienceId }, [experience.userId]);
    } else {
      await tx.like.deleteMany({ where: { userId, experienceId } });
      await tx.notification.deleteMany({ where: { type: 'LIKED', actorId: userId, experienceId } });
    }
  });
  revalidatePath('/', 'layout');
}
