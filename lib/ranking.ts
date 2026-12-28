/**
 * A stack is an ordered list, best first. A rating decides roughly where something lands; matchups
 * decide exactly where. These functions are pure so the browser and the server share the same rules.
 */

/** Four matchups can tell apart 15 slots, so look at most 7 places either side of the first guess. */
const WINDOW = 7;

/**
 * The slot (0..n) that disagrees with the fewest existing ratings. Ratings can be out of order in
 * the stack, because a 7 is allowed to beat a 9. Among equally good slots it takes the middle one.
 */
export function slotForRating(ratings: (number | null)[], rating: number): number {
  let cost = ratings.filter((r) => r !== null && r > rating).length;
  let best = cost;
  let slots = [0];

  ratings.forEach((r, i) => {
    if (r !== null && r > rating) cost -= 1;
    if (r !== null && r < rating) cost += 1;
    if (cost < best) {
      best = cost;
      slots = [i + 1];
    } else if (cost === best) {
      slots.push(i + 1);
    }
  });

  return slots[Math.floor(slots.length / 2)];
}

/** Range of slots still possible for the item being placed. Finished when lo === hi. */
export type Placement = { lo: number; hi: number };

export function startPlacement(count: number, slot: number): Placement {
  return { lo: Math.max(0, slot - WINDOW), hi: Math.min(count, slot + WINDOW) };
}

/** Index of the next opponent, or null when the slot is settled. */
export function opponentIndex({ lo, hi }: Placement): number | null {
  return lo < hi ? Math.floor((lo + hi) / 2) : null;
}

export function answerPlacement(placement: Placement, newItemWon: boolean): Placement {
  const pivot = opponentIndex(placement);
  if (pivot === null) return placement;
  return newItemWon ? { lo: placement.lo, hi: pivot } : { lo: pivot + 1, hi: placement.hi };
}

/** Moves `id` so that it sits at `slot`, counted in the list without `id`. */
export function moveTo(order: string[], id: string, slot: number): string[] {
  const rest = order.filter((other) => other !== id);
  return [...rest.slice(0, slot), id, ...rest.slice(slot)];
}
