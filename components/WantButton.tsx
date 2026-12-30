'use client';

import { useState, useTransition } from 'react';
import { Bookmark } from 'lucide-react';
import { addWant, removeWant, type WantInput } from '@/lib/actions/wants';

/** Puts something on your want to do list, or takes it off again. */
export default function WantButton({ thing, name, initial, small = false }: { thing: WantInput; name: string; initial: boolean; /** Only the icon, for rows and posts. */ small?: boolean }) {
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
      <button
        type="button"
        disabled={isPending}
        onClick={toggle}
        aria-pressed={wanted}
        aria-label={small ? `Want to do: ${name}` : undefined}
        className={small ? `flex min-h-11 min-w-11 items-center justify-center ${wanted ? 'text-ink' : ''}` : 'btn btn-quiet w-full whitespace-nowrap px-2'}
      >
        <Bookmark className="h-5 w-5 shrink-0" fill={wanted ? 'currentColor' : 'none'} aria-hidden />
        {!small && (wanted ? 'On your list' : 'Want to do')}
      </button>
      {error && (
        <span role="alert" className="text-sm font-semibold">
          {error}
        </span>
      )}
    </>
  );
}
