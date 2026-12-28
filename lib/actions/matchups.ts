'use server';

import { revalidatePath } from 'next/cache';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { applyResult, moveTo } from '@/lib/ranking';
import { lockStack, saveOrder } from '@/lib/stack';

export type Result = { winnerId: string; loserId: string };

/**
 * Finishes placing one experience: saves its matchups and puts it between two neighbours. Neighbours
 * rather than a number, so the answer still means the same if the stack changed in another tab.
 */
export async function placeExperience(
  experienceId: string,
  neighbours: { aboveId: string | null; belowId: string | null },
  results: Result[],
): Promise<void> {
  const userId = await requireUserId();

  await getDb().$transaction(async (tx) => {
    const order = (await lockStack(tx, userId)).map((item) => item.id);
    if (!order.includes(experienceId)) return;
    const rest = order.filter((id) => id !== experienceId);

    const below = neighbours.belowId ? rest.indexOf(neighbours.belowId) : -1;
    const above = neighbours.aboveId ? rest.indexOf(neighbours.aboveId) : -1;
    if (below !== -1) await saveOrder(tx, userId, moveTo(rest, experienceId, below));
    else if (above !== -1) await saveOrder(tx, userId, moveTo(rest, experienceId, above + 1));

    const valid = results
      .slice(0, 10)
      .filter((r) => r.winnerId !== r.loserId && order.includes(r.winnerId) && order.includes(r.loserId));
    await tx.matchup.createMany({ data: valid.map(({ winnerId, loserId }) => ({ userId, winnerId, loserId })) });
  });

  revalidatePath('/', 'layout');
}

/** Records one answer from the Versus page. Returns its id so it can be undone. */
export async function recordMatchup({ winnerId, loserId }: Result): Promise<string | null> {
  const userId = await requireUserId();

  return getDb().$transaction(async (tx) => {
    const order = (await lockStack(tx, userId)).map((item) => item.id);
    if (winnerId === loserId || !order.includes(winnerId) || !order.includes(loserId)) return null;
    await saveOrder(tx, userId, applyResult(order, winnerId, loserId));
    const matchup = await tx.matchup.create({ data: { userId, winnerId, loserId } });
    return matchup.id;
  });
}

/** Takes an answer back and returns the winner to where it was: just above `nextId`, or last. */
export async function undoMatchup(matchupId: string, nextId: string | null): Promise<void> {
  const userId = await requireUserId();

  await getDb().$transaction(async (tx) => {
    const order = (await lockStack(tx, userId)).map((item) => item.id);
    const matchup = await tx.matchup.findFirst({ where: { id: matchupId, userId } });
    if (!matchup) return;
    await tx.matchup.delete({ where: { id: matchup.id } });
    const rest = order.filter((id) => id !== matchup.winnerId);
    const slot = nextId === null ? rest.length : rest.indexOf(nextId);
    if (slot !== -1) await saveOrder(tx, userId, moveTo(rest, matchup.winnerId, slot));
  });
}
