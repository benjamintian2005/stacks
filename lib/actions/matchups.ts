'use server';

import { revalidatePath } from 'next/cache';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { arrange } from '@/lib/ranking';
import { lockStack, saveStack } from '@/lib/stack';

export type Result = { winnerId: string; loserId: string };

/**
 * Finishes placing one experience: saves its matchups, puts it between two neighbours, and returns its
 * new score. Neighbours rather than a number, so the answer still means the same if the stack changed in
 * another tab. Neighbours with a different reaction can't pull it out of its own group.
 */
export async function placeExperience(
  experienceId: string,
  neighbours: { aboveId: string | null; belowId: string | null },
  results: Result[],
): Promise<{ score: number; place: number; total: number } | null> {
  const userId = await requireUserId();

  const placed = await getDb().$transaction(async (tx) => {
    const stack = await lockStack(tx, userId);
    const item = stack.find((other) => other.id === experienceId);
    if (!item) return null;
    const rest = stack.filter((other) => other !== item);

    const below = rest.findIndex((other) => other.id === neighbours.belowId);
    const above = rest.findIndex((other) => other.id === neighbours.aboveId);
    const at = below !== -1 ? below : above !== -1 ? above + 1 : null;
    const next = at === null ? stack : [...rest.slice(0, at), item, ...rest.slice(at)];
    await saveStack(tx, userId, next);

    const ids = new Set(stack.map((other) => other.id));
    const valid = results.slice(0, 20).filter((r) => r.winnerId !== r.loserId && ids.has(r.winnerId) && ids.has(r.loserId));
    await tx.matchup.createMany({ data: valid.map(({ winnerId, loserId }) => ({ userId, winnerId, loserId })) });

    const ordered = arrange(next);
    const place = ordered.findIndex((other) => other.id === experienceId);
    return { score: ordered[place].score, place: place + 1, total: ordered.length };
  });

  revalidatePath('/', 'layout');
  return placed;
}
