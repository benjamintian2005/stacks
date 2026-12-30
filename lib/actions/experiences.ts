'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { REACTIONS, type Reaction } from '@/lib/ranking';
import { insertInMiddle, lockStack, saveStack } from '@/lib/stack';
import { completeThing } from '@/lib/things';

const logSchema = z.object({
  title: z.string().trim().min(1, 'Say what you did first').max(200, 'That title is too long'),
  category: z.enum(CATEGORIES),
  /** The known thing this is, or null when it is in the user's own words. */
  thing: z.object({ key: z.string().min(1).max(200), title: z.string().max(200), detail: z.string().max(300), date: z.iso.date().nullable() }).nullable(),
  reaction: z.enum(REACTIONS, 'Did you like it?'),
  description: z.string().trim().max(5000, 'That note is too long'),
  location: z.string().trim().max(200, 'That place name is too long'),
  experiencedAt: z.iso.date('Pick a date'),
  photoUrls: z.array(z.string().max(2000)).max(20, 'Up to 20 photos'),
});

export type LogExperienceInput = z.infer<typeof logSchema>;

export async function logExperience(input: LogExperienceInput): Promise<{ error: string }> {
  const userId = await requireUserId();
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { photoUrls, description, location, experiencedAt, thing, title, category, reaction } = parsed.data;

  if (thing) {
    // First one to log it sets it up; after that the row is only ever updated from Wikipedia.
    await getDb().thing.createMany({ data: [{ ...thing, category, location: location || null }], skipDuplicates: true });
    after(() => completeThing(thing.key));
  }

  const { id, rivals } = await getDb().$transaction(async (tx) => {
    const stack = await lockStack(tx, userId);
    const experience = await tx.experience.create({
      data: {
        userId,
        title,
        category,
        reaction,
        catalogKey: thing?.key ?? null,
        description: description || null,
        location: location || null,
        experiencedAt: new Date(experiencedAt),
        photos: { create: photoUrls.map((url, position) => ({ url, position })) },
      },
    });
    await tx.activityEvent.create({
      data: { actorId: userId, eventType: 'LOGGED_EXPERIENCE', experienceId: experience.id },
    });
    // Scored right away, so it has a place even if the matchups are skipped.
    await saveStack(tx, userId, insertInMiddle(stack, { id: experience.id, reaction }));
    return { id: experience.id, rivals: rivalsOf(stack, reaction) };
  });

  revalidatePath('/', 'layout');
  redirect(rivals > 0 ? `/rank/${id}` : `/experience/${id}`);
}

const rivalsOf = (stack: { reaction: Reaction }[], reaction: Reaction) => stack.filter((item) => item.reaction === reaction).length;

/** Changes your mind about something (or decides at last), then sends you to its matchups. */
export async function reactToExperience(experienceId: string, reaction: Reaction): Promise<{ error: string }> {
  const userId = await requireUserId();
  if (!z.enum(REACTIONS).safeParse(reaction).success) return { error: 'Did you like it?' };

  const rivals = await getDb().$transaction(async (tx) => {
    const stack = (await lockStack(tx, userId)).filter((item) => item.id !== experienceId);
    const { count } = await tx.experience.updateMany({ where: { id: experienceId, userId }, data: { reaction } });
    if (count === 0) return null;
    // It is about to be compared afresh, and the old answers may say the opposite.
    await tx.matchup.deleteMany({ where: { userId, OR: [{ winnerId: experienceId }, { loserId: experienceId }] } });
    await saveStack(tx, userId, insertInMiddle(stack, { id: experienceId, reaction }));
    return rivalsOf(stack, reaction);
  });
  if (rivals === null) return { error: "That experience doesn't exist any more" };

  revalidatePath('/', 'layout');
  redirect(rivals > 0 ? `/rank/${experienceId}` : `/experience/${experienceId}`);
}

export async function deleteExperience(experienceId: string) {
  const userId = await requireUserId();

  await getDb().$transaction(async (tx) => {
    const stack = await lockStack(tx, userId);
    await tx.experience.deleteMany({ where: { id: experienceId, userId } });
    await saveStack(tx, userId, stack.filter((item) => item.id !== experienceId));
  });

  revalidatePath('/', 'layout');
  redirect('/');
}
