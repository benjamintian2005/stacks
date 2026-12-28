'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import Duel, { type Contender } from '@/components/Duel';
import { recordMatchup, undoMatchup } from '@/lib/actions/matchups';
import { applyResult, nextPair, pairKey } from '@/lib/ranking';

type Last = { order: string[]; pair: [string, string]; winnerId: string; saved: Promise<string | null> };

/** Endless matchups between neighbours in the stack. An upset moves the winner above the loser. */
export default function VersusGame({
  contenders,
  played,
  firstPair,
}: {
  /** The whole stack, best first. */
  contenders: Contender[];
  /** Pairs already answered, as pairKey strings. */
  played: string[];
  firstPair: [string, string] | null;
}) {
  const [order, setOrder] = useState(() => contenders.map((c) => c.id));
  const [pair, setPair] = useState(firstPair);
  const [last, setLast] = useState<Last | null>(null);
  const [failed, setFailed] = useState(false);
  const seen = useRef(new Set(played));
  /** Answers are sent one after another, so quick taps are saved in the order they were made. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const byId = new Map(contenders.map((c) => [c.id, c]));

  const send = useCallback(<T,>(task: () => Promise<T>): Promise<T | null> => {
    const run = queue.current.then(task).catch(() => {
      setFailed(true);
      return null;
    });
    queue.current = run;
    return run;
  }, []);

  const onPick = useCallback(
    (winner: 0 | 1) => {
      if (!pair) return;
      const winnerId = pair[winner];
      const loserId = pair[winner === 0 ? 1 : 0];
      const next = applyResult(order, winnerId, loserId);
      seen.current.add(pairKey(...pair));
      setLast({ order, pair, winnerId, saved: send(() => recordMatchup({ winnerId, loserId })) });
      setOrder(next);
      setPair(nextPair(next, seen.current));
    },
    [order, pair, send],
  );

  const skip = () => {
    if (!pair) return;
    seen.current.add(pairKey(...pair));
    setLast(null);
    setPair(nextPair(order, seen.current));
  };

  const undo = () => {
    if (!last) return;
    const { order: before, pair: previousPair, winnerId, saved } = last;
    const nextId = before[before.indexOf(winnerId) + 1] ?? null;
    void send(async () => {
      const matchupId = await saved;
      if (matchupId) await undoMatchup(matchupId, nextId);
    });
    seen.current.delete(pairKey(...previousPair));
    setOrder(before);
    setPair(previousPair);
    setLast(null);
  };

  const outcome =
    last &&
    (order === last.order
      ? `${byId.get(last.winnerId)?.title} stays ahead.`
      : `Upset. ${byId.get(last.winnerId)?.title} moves up to #${order.indexOf(last.winnerId) + 1}.`);

  return (
    <div>
      {failed ? (
        <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
          Your last answers didn&apos;t save.{' '}
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 underline">
            Reload to continue
          </button>
        </p>
      ) : pair ? (
        <>
          <h1 className="title mb-3 text-3xl">Which was better?</h1>
          <Duel pair={[byId.get(pair[0])!, byId.get(pair[1])!]} onPick={onPick} />
          <button type="button" onClick={skip} className="btn btn-quiet mt-3 w-full">
            Too close to call
          </button>
        </>
      ) : (
        <>
          <h1 className="title text-4xl">Nothing left to settle</h1>
          <p className="mt-3 text-lg">You&apos;ve compared everything that sits close together. Log something new to shake it up.</p>
          <div className="mt-6 flex gap-2">
            <Link href="/" className="btn btn-main flex-1">
              See your stack
            </Link>
            <Link href="/log" className="btn btn-quiet flex-1">
              Log something
            </Link>
          </div>
        </>
      )}
      <div className="mt-2 flex min-h-12 items-center justify-between gap-3 text-sm">
        <p role="status">{!failed && outcome}</p>
        {last && !failed && (
          <button type="button" onClick={undo} className="min-h-12 px-2 font-bold underline underline-offset-2">
            Undo
          </button>
        )}
      </div>
    </div>
  );
}
