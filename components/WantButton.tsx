'use client';

import { useState, useTransition } from 'react';
import { addWant, removeWant, type WantInput } from '@/lib/actions/wants';

/** Puts something on your want to do list, or takes it off again. */
export default function WantButton({
  thing,
  name,
  initial,
  add = 'Want to do',
  remove = 'On your list, take it off',
}: {
  thing: WantInput;
  name: string;
  initial: boolean;
  /** What it says when it isn't, and when it is on your list. */
  add?: string;
  remove?: string;
}) {
  const [wanted, setWanted] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggle = () => {
    const next = !wanted;
    setWanted(next);
    setError(null);
    startTransition(async () => {
      const failed = await (next ? addWant(thing) : removeWant(thing.key)).catch(() => ({ error: "That didn't save. Try again." }));
      if (failed) {
        setWanted(!next);
        setError(failed.error);
      }
    });
  };

  return (
    <>
      <button type="button" disabled={isPending} onClick={toggle} className="link shrink-0 disabled:text-ink">
        {wanted ? remove : add}
        <span className="sr-only">: {name}</span>
      </button>
      {error && (
        <span role="alert" className="text-bad">
          {error}
        </span>
      )}
    </>
  );
}
