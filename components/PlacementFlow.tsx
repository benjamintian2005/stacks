'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import Duel, { type Contender } from '@/components/Duel';
import { placeExperience, type Result } from '@/lib/actions/matchups';
import { answerPlacement, opponentIndex, startPlacement } from '@/lib/ranking';

/** Up to four quick matchups that find the exact spot for something just rated. */
export default function PlacementFlow({
  item,
  others,
  slot,
}: {
  item: Contender;
  /** Everything else in the stack, best first. */
  others: Contender[];
  /** Where the rating put it, counted among `others`. */
  slot: number;
}) {
  const [placement, setPlacement] = useState(() => startPlacement(others.length, slot));
  const [results, setResults] = useState<Result[]>([]);
  const [finalSlot, setFinalSlot] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);

  const save = useCallback(
    async (at: number, answers: Result[]) => {
      if (saving.current) return;
      saving.current = true;
      setFailed(false);
      setFinalSlot(at);
      try {
        await placeExperience(item.id, { aboveId: others[at - 1]?.id ?? null, belowId: others[at]?.id ?? null }, answers);
      } catch {
        setFailed(true);
      }
      saving.current = false;
    },
    [item.id, others],
  );

  const rivalIndex = opponentIndex(placement);

  const onPick = useCallback(
    (winner: 0 | 1) => {
      if (rivalIndex === null || finalSlot !== null) return;
      const rival = others[rivalIndex];
      const won = winner === 0;
      const answers = [...results, won ? { winnerId: item.id, loserId: rival.id } : { winnerId: rival.id, loserId: item.id }];
      const next = answerPlacement(placement, won);
      setResults(answers);
      setPlacement(next);
      if (opponentIndex(next) === null) void save(next.lo, answers);
    },
    [finalSlot, item.id, others, placement, results, rivalIndex, save],
  );

  if (finalSlot !== null || rivalIndex === null) {
    const at = finalSlot ?? placement.lo;
    return (
      <div role="status">
        <p className="title text-7xl tabular-nums">
          #{at + 1}
          <span className="text-3xl"> of {others.length + 1}</span>
        </p>
        <p className="mt-3 text-lg font-semibold">{item.title}</p>
        <p className="text-mute">
          {others[at - 1] && `Just behind ${others[at - 1].title}. `}
          {others[at] && `Ahead of ${others[at].title}.`}
        </p>
        {failed && (
          <p role="alert" className="mt-4 font-semibold text-red-700 dark:text-red-400">
            That didn&apos;t save.{' '}
            <button type="button" onClick={() => void save(at, results)} className="min-h-11 underline">
              Try again
            </button>
          </p>
        )}
        <div className="mt-6 flex gap-2">
          <Link href="/" className="btn btn-main flex-1">
            See your stack
          </Link>
          <Link href="/log" className="btn btn-quiet flex-1">
            Log another
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="title mb-3 text-3xl">Which was better?</h1>
      <Duel pair={[item, others[rivalIndex]]} onPick={onPick} />
      <button type="button" onClick={() => void save(rivalIndex + 1, results)} className="btn btn-quiet mt-3 w-full">
        Too close to call
      </button>
    </div>
  );
}
