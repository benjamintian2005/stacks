import { describe, expect, it } from 'vitest';
import { answerPlacement, arrange, opponentIndex, scoreAt, startPlacement, type Reaction } from '@/lib/ranking';
import { insertInMiddle } from '@/lib/stack';

describe('scores', () => {
  it('start in the middle and spread out as there is more to compare with', () => {
    expect(scoreAt('LIKED', 0, 1)).toBe(8.4);
    expect([0, 1].map((i) => scoreAt('LIKED', i, 2))).toEqual([9.2, 7.5]);
    expect(scoreAt('LIKED', 0, 40)).toBe(10);
    expect(scoreAt('DISLIKED', 39, 40)).toBe(0);
  });

  it('never let something fine reach something liked, whatever the numbers', () => {
    for (const count of [1, 2, 7, 60, 500]) {
      expect(scoreAt('LIKED', count - 1, count)).toBeGreaterThan(scoreAt('FINE', 0, count));
      expect(scoreAt('FINE', count - 1, count)).toBeGreaterThan(scoreAt('DISLIKED', 0, count));
    }
  });
});

describe('arrange', () => {
  it('sorts by reaction and leaves the order within each alone', () => {
    const items: { id: string; reaction: Reaction }[] = [
      { id: 'bad', reaction: 'DISLIKED' }, { id: 'good', reaction: 'LIKED' }, { id: 'ok', reaction: 'FINE' }, { id: 'also good', reaction: 'LIKED' },
    ];
    expect(arrange(items).map(({ id, score }) => [id, score])).toEqual([['good', 9.2], ['also good', 7.5], ['ok', 5], ['bad', 1.7]]);
  });
});

describe('insertInMiddle', () => {
  const stack = [
    { id: 'a', reaction: 'LIKED' as const }, { id: 'b', reaction: 'LIKED' as const }, { id: 'c', reaction: 'DISLIKED' as const },
  ];
  it('goes between things with the same reaction', () => {
    expect(arrange(insertInMiddle(stack, { id: 'x', reaction: 'LIKED' })).map((i) => i.id)).toEqual(['a', 'x', 'b', 'c']);
    expect(arrange(insertInMiddle(stack, { id: 'x', reaction: 'FINE' })).map((i) => i.id)).toEqual(['a', 'b', 'x', 'c']);
    expect(arrange(insertInMiddle(stack, { id: 'b', reaction: 'DISLIKED' })).map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(insertInMiddle([], { id: 'x', reaction: 'FINE' })).toEqual([{ id: 'x', reaction: 'FINE' }]);
  });
});

describe('placement', () => {
  /** Plays out a placement where the new item truly belongs at `target`. */
  function place(rivals: number, target: number) {
    let placement = startPlacement(rivals);
    let questions = 0;
    for (let index = opponentIndex(placement); index !== null; index = opponentIndex(placement)) {
      placement = answerPlacement(placement, target <= index);
      questions += 1;
    }
    return { slot: placement.lo, questions };
  }

  it('finds every slot, in few questions', () => {
    for (const [rivals, most] of [[0, 0], [1, 1], [7, 3], [31, 5], [100, 7]]) {
      for (let target = 0; target <= rivals; target += 1) {
        const { slot, questions } = place(rivals, target);
        expect(slot).toBe(target);
        expect(questions).toBeLessThanOrEqual(most);
      }
    }
  });
});
