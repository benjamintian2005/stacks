import { describe, expect, it } from 'vitest';
import { answerPlacement, applyResult, moveTo, nextPair, opponentIndex, pairKey, slotForRating, startPlacement } from '@/lib/ranking';

describe('slotForRating', () => {
  it('lands between higher and lower ratings', () => {
    expect(slotForRating([], 7)).toBe(0);
    expect(slotForRating([10, 9, 6, 3], 8)).toBe(2);
    expect(slotForRating([10, 9], 1)).toBe(2);
    expect(slotForRating([5, 4], 10)).toBe(0);
  });

  it('starts in the middle of a run of equal ratings', () => {
    expect(slotForRating([9, 8, 8, 8, 8, 5], 8)).toBe(3);
  });

  it('copes with a list that matchups have put out of rating order', () => {
    expect(slotForRating([10, 6, 9, 9, 4], 8)).toBe(4);
  });

  it('ignores missing ratings', () => {
    expect(slotForRating([null, null], 5)).toBe(1);
  });
});

describe('placement', () => {
  /** Plays out a placement where the new item truly belongs at `target`. */
  function place(count: number, start: number, target: number) {
    let placement = startPlacement(count, start);
    let questions = 0;
    for (let index = opponentIndex(placement); index !== null; index = opponentIndex(placement)) {
      placement = answerPlacement(placement, target <= index);
      questions += 1;
    }
    return { slot: placement.lo, questions };
  }

  it('finds every slot near the first guess in at most four questions', () => {
    for (let target = 13; target <= 27; target += 1) {
      const { slot, questions } = place(100, 20, target);
      expect(slot).toBe(target);
      expect(questions).toBeLessThanOrEqual(4);
    }
  });

  it('handles the ends and tiny lists', () => {
    expect(place(0, 0, 0)).toEqual({ slot: 0, questions: 0 });
    expect(place(1, 0, 1)).toEqual({ slot: 1, questions: 1 });
    expect(place(5, 5, 0).slot).toBe(0);
  });
});

describe('applyResult', () => {
  it('moves an upset winner to just above the one it beat', () => {
    expect(applyResult(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('changes nothing when the favourite wins or an id is unknown', () => {
    const order = ['a', 'b', 'c'];
    expect(applyResult(order, 'a', 'c')).toBe(order);
    expect(applyResult(order, 'x', 'c')).toBe(order);
  });

  it('moveTo counts slots without the moved item', () => {
    expect(moveTo(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
  });
});

describe('nextPair', () => {
  it('asks about neighbours first, never repeats, then stops', () => {
    const order = ['a', 'b', 'c'];
    const played = new Set<string>();
    const asked: string[] = [];
    for (let pair = nextPair(order, played); pair; pair = nextPair(order, played)) {
      played.add(pairKey(...pair));
      asked.push(pairKey(...pair));
    }
    expect(asked.slice(0, 2).sort()).toEqual(['a|b', 'b|c']);
    expect(asked).toHaveLength(3);
    expect(nextPair(['a'], new Set())).toBeNull();
  });
});
