'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { canStillDo } from '@/lib/suggest/wish';
import { saveThing } from '@/lib/things';

const wantSchema = z.object({
  key: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(200).regex(/[\p{L}\p{N}]/u, 'Say it in words.'),
  detail: z.string().max(300),
  verb: z.string().trim().max(40).regex(/^[\p{L}' -]*$/u).nullable(),
  category: z.enum(CATEGORIES),
  /** The form asked the AI, and this passed. */
  passed: z.boolean().default(false),
  /** Where they want to do it. */
  location: z.string().trim().max(200).nullable(),
});

export type WantInput = z.input<typeof wantSchema>;

/** Far more than anyone gets round to. */
const MOST = 500;

export async function addWant(input: WantInput): Promise<{ error: string } | null> {
  const userId = await requireUserId();
  const parsed = wantSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Something is missing' };
  const { location, ...rest } = parsed.data;
  if (!canStillDo(rest.key)) return { error: 'That one is over' };
  if ((await getDb().want.count({ where: { userId } })) >= MOST) return { error: 'Your list is full. Do a few of these first.' };

  const key = await saveThing({ ...rest, date: null, location: null });
  await getDb().want.createMany({ data: [{ userId, key, location: location || null }], skipDuplicates: true });
  revalidatePath('/', 'layout');
  return null;
}

export async function removeWant(key: string): Promise<void> {
  const userId = await requireUserId();
  await getDb().want.deleteMany({ where: { userId, key: String(key) } });
  revalidatePath('/', 'layout');
}
