'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { del } from '@vercel/blob';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isLocalMode } from '@/lib/local-mode';
import { later } from '@/lib/later';
import { tellModerators } from '@/lib/notifications';
import { KIND_LABEL, KINDS, REASON_LABEL, REASONS, type ReportKind } from '@/lib/reasons';
import { removeExperience } from '@/lib/stack';
import { isActivity, nameOf } from '@/lib/suggest/verbs';

type Result = { error: string } | null;

/** From now on the two don't see each other. `leave`: go to their profile, because the page you are on is about to be gone. */
export async function blockPerson(personId: string, leave = false): Promise<Result> {
  const userId = await requireUserId();
  const person = await getDb().profile.findUnique({ where: { id: String(personId) }, select: { id: true, username: true } });
  if (!person || person.id === userId) return { error: 'That person is gone' };
  const theirs = { userId: person.id, experience: { userId } };

  await getDb().$transaction([
    getDb().block.createMany({ data: [{ blockerId: userId, blockedId: person.id }], skipDuplicates: true }),
    getDb().follow.deleteMany({ where: { OR: [{ followerId: userId, followingId: person.id }, { followerId: person.id, followingId: userId }] } }),
    getDb().notification.deleteMany({ where: { OR: [{ userId, actorId: person.id }, { userId: person.id, actorId: userId }] } }),
    // Otherwise everybody but you would still read what they wrote under your posts.
    getDb().comment.deleteMany({ where: theirs }),
    getDb().like.deleteMany({ where: theirs }),
  ]);
  revalidatePath('/', 'layout');
  if (leave) redirect(`/u/${person.username}`);
  return null;
}

/** Following each other again is up to them. */
export async function unblockPerson(personId: string): Promise<void> {
  const userId = await requireUserId();
  await getDb().block.deleteMany({ where: { blockerId: userId, blockedId: String(personId) } });
  revalidatePath('/', 'layout');
}

const reportSchema = z.object({
  kind: z.enum(KINDS),
  targetId: z.string().min(1).max(200),
  reason: z.enum(REASONS, 'Pick a reason'),
  note: z.string().trim().max(1000, 'That note is too long'),
});

/** Who made it, and what it says right now. */
async function lookUp(kind: ReportKind, id: string): Promise<{ personId: string; quote: string } | null> {
  if (kind === 'POST') {
    const post = await getDb().experience.findUnique({ where: { id }, select: { userId: true, title: true, catalogKey: true, description: true, location: true } });
    return post && { personId: post.userId, quote: [nameOf(post.catalogKey, post.title), post.location, post.description].filter(Boolean).join('\n') };
  }
  if (kind === 'COMMENT') {
    const comment = await getDb().comment.findUnique({ where: { id }, select: { userId: true, text: true } });
    return comment && { personId: comment.userId, quote: comment.text };
  }
  const person = await getDb().profile.findUnique({ where: { id }, select: { id: true, username: true, displayName: true, bio: true, website: true } });
  return person && { personId: person.id, quote: [person.displayName ?? person.username, person.bio, person.website].filter(Boolean).join('\n') };
}

/** Far more than anybody has reason to, so nobody can bury the real ones. */
const MOST_OPEN = 50;

export async function report(input: z.infer<typeof reportSchema>): Promise<Result> {
  const userId = await requireUserId();
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { kind, targetId, reason, note } = parsed.data;

  const found = await lookUp(kind, targetId);
  if (!found) return { error: 'That is gone already' };
  if (found.personId === userId) return { error: 'That one is yours' };
  if ((await getDb().report.count({ where: { reporterId: userId, resolvedAt: null } })) >= MOST_OPEN) return { error: 'You reported a lot already. We will look at those first.' };

  const isKnown = (await getDb().report.count({ where: { kind, targetId, resolvedAt: null } })) > 0;
  const data = { ...found, reason, note: note || null, createdAt: new Date(), resolvedAt: null };
  await getDb().report.upsert({ where: { reporterId_kind_targetId: { reporterId: userId, kind, targetId } }, create: { ...data, reporterId: userId, kind, targetId }, update: data });
  if (!isKnown) later('Telling moderators', () => tellModerators(`${REASON_LABEL[reason]}, about a ${KIND_LABEL[kind]}`, userId));
  return null;
}

async function requireModerator(): Promise<void> {
  const me = await getDb().profile.findUnique({ where: { id: await requireUserId() }, select: { isModerator: true } });
  if (!me?.isModerator) throw new Error('Only for moderators');
}

const resolve = (where: { kind: ReportKind; targetId: string } | { personId: string }) =>
  getDb().report.updateMany({ where: { ...where, resolvedAt: null }, data: { resolvedAt: new Date() } });

const targetSchema = z.object({ kind: z.enum(KINDS), targetId: z.string().min(1).max(200) });

/** Nothing wrong with it. */
export async function ignoreReports(input: z.infer<typeof targetSchema>): Promise<void> {
  await requireModerator();
  await resolve(targetSchema.parse(input));
  revalidatePath('/', 'layout');
}

/** Deletes the post or comment, with its photos. */
export async function deleteReported(input: z.infer<typeof targetSchema>): Promise<void> {
  await requireModerator();
  const { kind, targetId } = targetSchema.parse(input);
  if (kind === 'COMMENT') await getDb().comment.deleteMany({ where: { id: targetId } });
  if (kind === 'POST') {
    const photos = await getDb().$transaction(async (tx) => {
      const removed = await removeExperience(tx, targetId);
      if (!removed) return [];
      // A page somebody named just for this would still turn up in searches.
      const key = removed.catalogKey;
      if (key && isActivity(key) && (await tx.experience.count({ where: { catalogKey: key } })) + (await tx.want.count({ where: { key } })) === 0) await tx.thing.deleteMany({ where: { key } });
      const used = await tx.experiencePhoto.findMany({ where: { url: { in: removed.photos } }, select: { url: true } });
      // Whatever sits in a profile folder isn't from a post, whoever put its address in one.
      return removed.photos.filter((url) => !url.includes('/people/') && !used.some((photo) => photo.url === url));
    });
    if (photos.length > 0 && !isLocalMode) after(() => del(photos).catch((error) => console.warn('Could not delete the photos of a reported post', error)));
  }
  await resolve({ kind, targetId });
  revalidatePath('/', 'layout');
}

/** Hides someone and everything they made, and locks them out. Nothing is deleted, so it can be undone. */
export async function setSuspended(personId: string, suspended: boolean): Promise<void> {
  await requireModerator();
  const { count } = await getDb().profile.updateMany({ where: { id: String(personId), isModerator: false }, data: { suspendedAt: suspended ? new Date() : null } });
  if (suspended && count > 0) await resolve({ personId: String(personId) });
  revalidatePath('/', 'layout');
}
