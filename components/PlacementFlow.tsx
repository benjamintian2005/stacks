'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import Duel, { type Contender } from '@/components/Duel';
import Score from '@/components/Score';
import { placeExperience, type Result } from '@/lib/actions/matchups';
import { answerPlacement, opponentIndex, startPlacement } from '@/lib/ranking';

type Outcome = { score: number; place: number; total: number };

/** A few quick matchups that find the exact spot, and with it the score, of something just stacked. */
export default function PlacementFlow({
  item,
  rivals,
  page,
}: {
  item: Contender;
  /** Everything with the same reaction, best first. */
  rivals: Contender[];
  /** Where to find everyone else who did this. */
  page: { href: string; others: number } | null;
}) {
  const [placement, setPlacement] = useState(() => startPlacement(rivals.length));
  const [results, setResults] = useState<Result[]>([]);
  const [finalSlot, setFinalSlot] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);

  const save = useCallback(
    async (at: number, answers: Result[]) => {
      if (saving.current) return;
      saving.current = true;
      setFailed(false);
      setFinalSlot(at);
      try {
        setOutcome(await placeExperience(item.id, { aboveId: rivals[at - 1]?.id ?? null, belowId: rivals[at]?.id ?? null }, answers));
      } catch {
        setFailed(true);
      }
      saving.current = false;
    },
    [item.id, rivals],
  );

  const rivalIndex = opponentIndex(placement);

  const onPick = useCallback(
    (winner: 0 | 1) => {
      if (rivalIndex === null || finalSlot !== null) return;
      const rival = rivals[rivalIndex];
      const won = winner === 0;
      const answers = [...results, won ? { winnerId: item.id, loserId: rival.id } : { winnerId: rival.id, loserId: item.id }];
      const next = answerPlacement(placement, won);
      setResults(answers);
      setPlacement(next);
      if (opponentIndex(next) === null) void save(next.lo, answers);
    },
    [finalSlot, item.id, rivals, placement, results, rivalIndex, save],
  );

  if (finalSlot !== null || rivalIndex === null) {
    const at = finalSlot ?? placement.lo;
    return (
      <div role="status">
        <p className="text-lg font-semibold">You rated</p>
        <h1 className="title text-4xl">{item.title}</h1>
        <div className="mt-4 flex min-h-20 items-center gap-4">
          {outcome ? (
            <>
              <span className="scale-150 pl-4 pr-6">
                <Score value={outcome.score} size="large" />
              </span>
              <span className="text-lg font-semibold">
                #{outcome.place} of {outcome.total}
              </span>
            </>
          ) : (
            !failed && <span className="text-mute">Working out the score…</span>
          )}
        </div>
        <p className="mt-2 text-mute">
          {rivals[at - 1] && `Just behind ${rivals[at - 1].title}. `}
          {rivals[at] && `Ahead of ${rivals[at].title}.`}
        </p>
        {failed && (
          <p role="alert" className="mt-4 font-semibold text-red-700 dark:text-red-400">
            That didn&apos;t save.{' '}
            <button type="button" onClick={() => void save(at, results)} className="min-h-11 underline">
              Try again
            </button>
          </p>
        )}
        {page && (
          <Link href={page.href} className="mt-4 flex min-h-12 items-center text-lg font-bold underline underline-offset-4">
            {page.others <= 0 ? "You're the first here to do this" : page.others === 1 ? '1 other person did this too' : `${page.others} other people did this too`}
          </Link>
        )}
        <div className="mt-6 flex gap-2">
          <Link href={`/experience/${item.id}`} className="btn btn-main flex-1">
            See the post
          </Link>
          <Link href="/log" className="btn btn-quiet flex-1">
            Stack another
          </Link>
        </div>
      </div>
    );
  }

  const left = Math.ceil(Math.log2(placement.hi - placement.lo + 1));
  return (
    <div>
      <h1 className="title text-3xl">Which did you like more?</h1>
      <p className="mb-3 mt-1 text-mute">{left === 1 ? 'Last one' : `At most ${left} to go`}</p>
      <Duel pair={[item, rivals[rivalIndex]]} onPick={onPick} />
      <button type="button" onClick={() => void save(rivalIndex + 1, results)} className="btn btn-quiet mt-3 w-full">
        Too close to call
      </button>
    </div>
  );
}
