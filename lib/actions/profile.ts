'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { del } from '@vercel/blob';
import { z } from 'zod';
import { accountPicture, requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isLocalMode } from '@/lib/local-mode';
import { isOwnPicture } from '@/lib/uploads';
import { withUsernames } from '@/lib/usernames';
import { toWebsite } from '@/lib/website';

const usernameSchema = z.object({
  username: z
    .string()
    .min(3, 'At least 3 characters')
    .max(20, 'At most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers, and underscores only'),
  displayName: z.string().trim().max(50).optional(),
  /** An upload, "account" for the picture they signed in with, or null for none. */
  picture: z.string().max(2000).nullable().default(null),
});

export type CreateProfileInput = z.input<typeof usernameSchema>;
export type CreateProfileResult = { error: string } | { error?: undefined };

export async function createProfile(input: CreateProfileInput): Promise<CreateProfileResult> {
  const userId = await requireUserId();
  const parsed = usernameSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  }

  const { username, displayName, picture } = parsed.data;
  if ((await withUsernames(getDb(), [username])).length > 0) {
    return { error: 'That username is already taken' };
  }
  const avatarUrl = picture === 'account' ? await accountPicture() : picture && isOwnPicture(picture, userId) ? picture : null;

  await getDb().profile.create({
    data: {
      id: userId,
      username,
      displayName: displayName || username,
      avatarUrl,
    },
  });

  redirect('/');
}

const updateProfileSchema = z.object({
  displayName: z.string().trim().max(50, 'That name is too long'),
  bio: z.string().trim().max(300, 'That bio is too long'),
  website: z
    .string()
    .trim()
    .max(200, 'That link is too long')
    .refine((typed) => !typed || toWebsite(typed) !== null, "That link doesn't look right"),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export async function updateProfile(input: UpdateProfileInput): Promise<CreateProfileResult> {
  const userId = await requireUserId();
  const parsed = updateProfileSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  }

  await getDb().profile.update({
    where: { id: userId },
    data: {
      displayName: parsed.data.displayName || null,
      bio: parsed.data.bio || null,
      website: toWebsite(parsed.data.website),
    },
  });

  revalidatePath('/', 'layout');
  return {};
}

const pictureSchema = z.object({ which: z.enum(['avatarUrl', 'bannerUrl']), url: z.string().max(2000).nullable() });

/** Changes or removes your profile picture or cover, and deletes the one it replaces. */
export async function setPicture(input: z.infer<typeof pictureSchema>): Promise<CreateProfileResult> {
  const userId = await requireUserId();
  const parsed = pictureSchema.safeParse(input);
  if (!parsed.success || (parsed.data.url !== null && !isOwnPicture(parsed.data.url, userId))) return { error: "That photo didn't upload. Try it again." };
  const { which, url } = parsed.data;

  const before = await getDb().profile.findUniqueOrThrow({ where: { id: userId }, select: { avatarUrl: true, bannerUrl: true } });
  await getDb().profile.update({ where: { id: userId }, data: { [which]: url } });
  const old = before[which];
  if (old && old !== url && !isLocalMode && isOwnPicture(old, userId)) {
    // Nobody sees it any more. If this fails it only takes up a little space.
    after(() => del(old).catch((error) => console.warn('Could not delete an old picture', error)));
  }
  revalidatePath('/', 'layout');
  return {};
}

const areaSchema = z
  .object({ name: z.string().trim().min(1).max(100), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
  .nullable();

/** The city used for "near you". Null removes it. */
export async function setArea(input: z.infer<typeof areaSchema>): Promise<CreateProfileResult> {
  const userId = await requireUserId();
  const parsed = areaSchema.safeParse(input);
  if (!parsed.success) return { error: "That place didn't work. Try another one." };
  const area = parsed.data;
  // One decimal is about 10 km: enough to find people nearby, useless for finding someone's street.
  const coarse = (degrees: number) => Math.round(degrees * 10) / 10;
  await getDb().profile.update({
    where: { id: userId },
    data: { areaName: area?.name ?? null, areaLat: area ? coarse(area.lat) : null, areaLng: area ? coarse(area.lng) : null },
  });
  revalidatePath('/', 'layout');
  return {};
}
