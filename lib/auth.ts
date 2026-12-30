import { cache } from 'react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { getDb } from './db';
import { isLocalMode, LOCAL_USER_ID } from './local-mode';

export const getCurrentUserId = cache(async () => {
  if (isLocalMode) return LOCAL_USER_ID;
  const { userId } = await auth();
  return userId;
});

export const getCurrentProfile = cache(async () => {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  return getDb().profile.findUnique({ where: { id: userId } });
});

/** The picture of the account someone signed in with, like their Google photo. Null when it is only a placeholder. */
export async function accountPicture(): Promise<string | null> {
  if (isLocalMode) return null;
  const user = await currentUser();
  return user?.hasImage && new URL(user.imageUrl).hostname === 'img.clerk.com' ? user.imageUrl : null;
}

export async function requireUserId(): Promise<string> {
  const userId = await getCurrentUserId();
  if (!userId) redirect('/sign-in');
  return userId;
}

/** Redirects to /welcome if the signed-in Clerk user has no Profile row yet. */
export async function requireProfile() {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/welcome');
  return profile;
}
