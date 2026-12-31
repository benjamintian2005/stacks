'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { mentionedPeople, notify } from '@/lib/notifications';
import { visibleTo } from '@/lib/safety';

const commentSchema = z.object({ experienceId: z.string().min(1), text: z.string().trim().min(1, 'Say something first').max(2000, 'That comment is too long') });

export async function addComment(input: z.infer<typeof commentSchema>): Promise<{ error: string } | null> {
  const userId = await requireUserId();
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { experienceId, text } = parsed.data;

  const isDone = await getDb().$transaction(async (tx) => {
    const experience = await tx.experience.findFirst({ where: { id: experienceId, user: visibleTo(userId) }, select: { userId: true } });
    if (!experience) return false;
    const { id: commentId } = await tx.comment.create({ data: { userId, experienceId, text } });
    await notify(tx, { type: 'COMMENTED', actorId: userId, experienceId, commentId }, [experience.userId]);
    const mentioned = await mentionedPeople(tx, text);
    await notify(tx, { type: 'MENTIONED', actorId: userId, experienceId, commentId }, mentioned.filter((person) => person !== experience.userId));
    return true;
  });
  if (!isDone) return { error: 'That post was deleted' };
  revalidatePath('/', 'layout');
  return null;
}

/** Your own comments, and anybody's on your own posts. */
export async function deleteComment(commentId: string): Promise<void> {
  const userId = await requireUserId();
  await getDb().comment.deleteMany({ where: { id: commentId, OR: [{ userId }, { experience: { userId } }] } });
  revalidatePath('/', 'layout');
}
