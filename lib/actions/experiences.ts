'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { moveTo, slotForRating } from '@/lib/ranking';
import { lockStack, saveOrder } from '@/lib/stack';

const ratingSchema = z.number().int().min(1).max(10);

const logSchema = z.object({
  title: z.string().trim().min(1, 'Say what you did first').max(200, 'That title is too long'),
  category: z.enum(CATEGORIES),
  catalogKey: z.string().max(200).nullable(),
  rating: ratingSchema.nullable(),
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
  const { photoUrls, description, location, experiencedAt, ...rest } = parsed.data;

  const { id, rivals } = await getDb().$transaction(async (tx) => {
    const stack = await lockStack(tx, userId);
    const experience = await tx.experience.create({
      data: {
        ...rest,
        userId,
        description: description || null,
        location: location || null,
        experiencedAt: new Date(experiencedAt),
        photos: { create: photoUrls.map((url, position) => ({ url, position })) },
      },
    });
    await tx.activityEvent.create({
      data: { actorId: userId, eventType: 'LOGGED_EXPERIENCE', experienceId: experience.id },
    });
    // Placed by its rating right away, so it has a spot even if the matchups are skipped.
    if (rest.rating !== null) await placeByRating(tx, userId, stack, experience.id, rest.rating);
    return { id: experience.id, rivals: stack.length };
  });

  revalidatePath('/', 'layout');
  redirect(rest.rating !== null && rivals > 0 ? `/rank/${id}` : `/experience/${id}`);
}

/** Rates (or re-rates) something, then sends you to its matchups. */
export async function rateExperience(experienceId: string, rating: number): Promise<{ error: string }> {
  const userId = await requireUserId();
  const parsed = ratingSchema.safeParse(rating);
  if (!parsed.success) return { error: 'Pick a number from 1 to 10' };

  const rivals = await getDb().$transaction(async (tx) => {
    const stack = (await lockStack(tx, userId)).filter((item) => item.id !== experienceId);
    const { count } = await tx.experience.updateMany({ where: { id: experienceId, userId }, data: { rating: parsed.data } });
    if (count === 0) return null;
    await placeByRating(tx, userId, stack, experienceId, parsed.data);
    return stack.length;
  });
  if (rivals === null) return { error: "That experience doesn't exist any more" };

  revalidatePath('/', 'layout');
  redirect(rivals > 0 ? `/rank/${experienceId}` : `/experience/${experienceId}`);
}

async function placeByRating(
  tx: Parameters<typeof saveOrder>[0],
  userId: string,
  stack: { id: string; rating: number | null }[],
  id: string,
  rating: number,
): Promise<void> {
  const slot = slotForRating(stack.map((item) => item.rating), rating);
  await saveOrder(tx, userId, moveTo(stack.map((item) => item.id), id, slot));
}

export async function deleteExperience(experienceId: string) {
  const userId = await requireUserId();

  await getDb().experience.deleteMany({ where: { id: experienceId, userId } });

  revalidatePath('/', 'layout');
  redirect('/');
}
