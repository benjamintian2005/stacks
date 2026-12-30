/**
 * A stack is an ordered list, best first. You say whether you liked something; matchups against things
 * you felt the same about find its exact place; the place decides the score. Nobody types a number.
 * These functions are pure so the browser and the server share the same rules.
 */

/** Best first: everything liked ranks above everything that was fine. */
export const REACTIONS = ['LIKED', 'FINE', 'DISLIKED'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const REACTION_LABEL: Record<Reaction, string> = {
  LIKED: 'Liked it',
  FINE: 'It was fine',
  DISLIKED: "Didn't like it",
};

/** Lowest and highest score each reaction can end up with. */
const BAND: Record<Reaction, [number, number]> = { LIKED: [6.7, 10], FINE: [3.4, 6.6], DISLIKED: [0, 3.3] };

/**
 * Score out of 10 for the item at `index` (0 = best) of `count` with the same reaction. Items sit in the
 * middle of equal steps, so your first favourite is an 8.4 and has to beat more things to get near 10.
 */
export function scoreAt(reaction: Reaction, index: number, count: number): number {
  const [low, high] = BAND[reaction];
  return Math.round((high - ((high - low) * (index + 0.5)) / count) * 10) / 10;
}

/** Puts a stack in order of reaction, keeping the order within each, and scores everything in it. */
export function arrange<T extends { reaction: Reaction }>(items: T[]): (T & { score: number })[] {
  return REACTIONS.flatMap((reaction) => {
    const group = items.filter((item) => item.reaction === reaction);
    return group.map((item, i) => ({ ...item, score: scoreAt(reaction, i, group.length) }));
  });
}

/** Range of slots still possible for the item being placed. Finished when lo === hi. */
export type Placement = { lo: number; hi: number };

/** Halving the range each time, 7 rivals take 3 questions, 31 take 5 and 127 take 7. */
export const startPlacement = (rivals: number): Placement => ({ lo: 0, hi: rivals });

/** Index of the next opponent, or null when the slot is settled. */
export function opponentIndex({ lo, hi }: Placement): number | null {
  return lo < hi ? Math.floor((lo + hi) / 2) : null;
}

export function answerPlacement(placement: Placement, newItemWon: boolean): Placement {
  const pivot = opponentIndex(placement);
  if (pivot === null) return placement;
  return newItemWon ? { lo: placement.lo, hi: pivot } : { lo: pivot + 1, hi: placement.hi };
}
