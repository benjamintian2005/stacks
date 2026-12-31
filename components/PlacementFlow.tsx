'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import Duel, { type Contender } from '@/components/Duel';
import Pile from '@/components/Pile';
import Print, { Picture } from '@/components/Print';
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
    const between = [rivals[at - 1] && `Just behind ${rivals[at - 1].title}.`, rivals[at] && `Ahead of ${rivals[at].title}.`].filter(Boolean).join(' ');
    return (
      <div>
        <div className="mb-6.5 pt-1">
          <Pile under={page?.others ?? 0}>
            <Print photo={item.photoUrl && <Picture url={item.photoUrl} alt="" date={item.date} />}>
              <div role="status">
                <div className="flex gap-3">
                  <h1 className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">{item.title}</h1>
                  {outcome && (
                    <span className="tabular-nums">
                      {outcome.score.toFixed(1)}
                      <span className="sr-only"> out of 10</span>
                    </span>
                  )}
                </div>
                <p>{outcome ? `No. ${outcome.place} of ${outcome.total}. ${between}` : failed ? '' : 'Working out the score…'}</p>
              </div>
            </Print>
          </Pile>
        </div>
        {failed && (
          <p role="alert" className="text-bad">
            That didn&apos;t save.{' '}
            <button type="button" onClick={() => void save(at, results)} className="link">
              Try again
            </button>
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-x-5.5">
          <Link href={`/experience/${item.id}`} replace className="link">
            See it
          </Link>
          {page && page.others > 0 && (
            <Link href={page.href} replace className="link">
              {page.others === 1 ? '1 other did too' : `${page.others} others did too`}
            </Link>
          )}
          <Link href="/log" replace className="link">
            Stack another
          </Link>
        </div>
        {page && page.others <= 0 && <p className="text-mute">You&apos;re the first here to do this.</p>}
      </div>
    );
  }

  const left = Math.ceil(Math.log2(placement.hi - placement.lo + 1));
  return (
    <div>
      <div className="mb-3.5 flex justify-between gap-3">
        <h1 className="font-bold">Which was better?</h1>
        <p className="text-mute">{left === 1 ? 'Last one' : `${left} to go`}</p>
      </div>
      <Duel pair={[item, rivals[rivalIndex]]} onPick={onPick} />
      <button type="button" onClick={() => void save(rivalIndex + 1, results)} className="link mt-2">
        Too close to call
      </button>
    </div>
  );
}
