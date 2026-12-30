'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { mentionedPeople, notify, whoDidItToo } from '@/lib/notifications';
import { REACTIONS, type Reaction } from '@/lib/ranking';
import { insertInMiddle, lockStack, saveStack } from '@/lib/stack';
import { wholeTourKey } from '@/lib/suggest/link';
import { didKey, isActivity } from '@/lib/suggest/verbs';
import { saveThing } from '@/lib/things';
import { isUpload } from '@/lib/uploads';

const logSchema = z.object({
  // The words become the address of its page, so there has to be at least one.
  title: z.string().trim().min(1, 'Say what you did first').max(200, 'That title is too long').regex(/[\p{L}\p{N}]/u, 'Say it in words.'),
  category: z.enum(CATEGORIES),
  /** The known thing this is, or null when nobody has named it yet. */
  thing: z.object({ key: z.string().min(1).max(200), title: z.string().max(200), detail: z.string().max(300), date: z.iso.date().nullable() }).nullable(),
  /** "went", "listened to". Empty when the title starts with its own: "jumped off a cliff". */
  verb: z.string().trim().max(40).regex(/^[\p{L}' -]*$/u),
  /** The form asked the AI, and this passed. The form is also what stops things that don't, see lib/suggest/stackable.ts. */
  passed: z.boolean(),
  reaction: z.enum(REACTIONS, 'Did you like it?'),
  description: z.string().trim().max(5000, 'That note is too long'),
  location: z.string().trim().max(200, 'That place name is too long'),
  experiencedAt: z.iso.date('Pick a date'),
  photoUrls: z.array(z.string().max(2000).refine(isUpload, "One of the photos didn't upload. Try it again.")).max(20, 'Up to 20 photos'),
});

export type LogExperienceInput = z.infer<typeof logSchema>;

export async function logExperience(input: LogExperienceInput): Promise<{ error: string }> {
  const userId = await requireUserId();
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { photoUrls, description, location, experiencedAt, title, verb, category, reaction, passed } = parsed.data;

  const known = parsed.data.thing;
  const key = await saveThing(
    known && !isActivity(known.key)
      ? { ...known, category, verb: null, location: location || null, passed }
      : { key: didKey(title), title, category, verb, detail: '', date: null, location: null, passed },
  );

  const { id, rivals } = await getDb().$transaction(async (tx) => {
    const stack = await lockStack(tx, userId);
    const others = await whoDidItToo(tx, key, userId);
    const experience = await tx.experience.create({
      data: {
        userId,
        title,
        verb,
        category,
        reaction,
        catalogKey: key,
        description: description || null,
        location: location || null,
        experiencedAt: new Date(experiencedAt),
        photos: { create: photoUrls.map((url, position) => ({ url, position })) },
      },
    });
    // Done, so it comes off the list. One night of a tour is the tour.
    await tx.want.deleteMany({ where: { userId, key: { in: [key, wholeTourKey(key) ?? key] } } });
    await tx.activityEvent.create({
      data: { actorId: userId, eventType: 'LOGGED_EXPERIENCE', experienceId: experience.id },
    });
    const mentioned = await mentionedPeople(tx, description);
    await notify(tx, { type: 'MENTIONED', actorId: userId, experienceId: experience.id }, mentioned);
    await notify(tx, { type: 'DID_TOO', actorId: userId, experienceId: experience.id }, others.filter((other) => !mentioned.includes(other)));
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

const editSchema = logSchema.pick({ description: true, location: true, experiencedAt: true });

/** Changes what you said about it, and when and where it was. What you did stays: that decides the page and the rank. */
export async function editExperience(experienceId: string, input: z.infer<typeof editSchema>): Promise<{ error: string }> {
  const userId = await requireUserId();
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { description, location, experiencedAt } = parsed.data;

  const isDone = await getDb().$transaction(async (tx) => {
    const before = await tx.experience.findFirst({ where: { id: experienceId, userId }, select: { description: true } });
    if (!before) return false;
    await tx.experience.update({
      where: { id: experienceId },
      data: { description: description || null, location: location || null, experiencedAt: new Date(experiencedAt) },
    });
    await notify(tx, { type: 'MENTIONED', actorId: userId, experienceId }, await mentionedPeople(tx, description, before.description));
    return true;
  });
  if (!isDone) return { error: "That experience doesn't exist any more" };

  revalidatePath('/', 'layout');
  redirect(`/experience/${experienceId}`);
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
